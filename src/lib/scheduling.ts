/**
 * Camada de serviço do agendamento: carrega dados do banco, aplica o motor de
 * disponibilidade e realiza reservas de forma transacional (sem overbooking).
 */
import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "./db";
import {
  computeDaySlots,
  CUSTOMER_MIN_LEAD_MINUTES,
  pickLubricator,
  type ActiveBooking,
  type DayHours,
  type Slot,
} from "./availability";
import { HttpError } from "./http";
import { addDaysStr, dateStrToDbDate, dbDateToStr, storeDayRangeUtc, toStoreParts, weekdayOf } from "./time";

export type Mode = "customer" | "admin";

/** Quantos dias à frente o cliente pode agendar. */
export const BOOKING_WINDOW_DAYS = 30;

async function loadContext(db: Db, from: string, to: string) {
  const start = storeDayRangeUtc(from).start;
  const end = storeDayRangeUtc(to).end;
  const queries = [
    () => db.storeHours.findMany(),
    () => db.storeHourException.findMany({ where: { date: { gte: dateStrToDbDate(from), lte: dateStrToDbDate(to) } } }),
    () => db.lubricator.findMany({ where: { active: true }, include: { shifts: true }, orderBy: { name: "asc" } }),
    () =>
      db.appointment.findMany({
        where: { status: "SCHEDULED", startsAt: { gte: start, lt: end } },
        select: { id: true, lubricatorId: true, startsAt: true },
      }),
  ] as const;
  // Fora de transação: consultas em paralelo (pool). Dentro de uma transação a
  // conexão é única, então executamos em sequência (o pg não aceita queries concorrentes no mesmo client).
  type R = [Awaited<ReturnType<(typeof queries)[0]>>, Awaited<ReturnType<(typeof queries)[1]>>, Awaited<ReturnType<(typeof queries)[2]>>, Awaited<ReturnType<(typeof queries)[3]>>];
  let results: R;
  if (db === prisma) {
    results = (await Promise.all(queries.map((q) => q()))) as R;
  } else {
    const out: unknown[] = [];
    for (const q of queries) out.push(await q());
    results = out as R;
  }
  const [weekly, exceptions, lubricators, bookings] = results;
  const weeklyMap = new Map(weekly.map((w) => [w.weekday, w]));
  const excMap = new Map(exceptions.map((e) => [dbDateToStr(e.date), e]));
  return { weeklyMap, excMap, lubricators, bookings };
}

type Ctx = Awaited<ReturnType<typeof loadContext>>;

function hoursFor(ctx: Ctx, date: string): DayHours & { exceptionReason?: string | null } {
  const exc = ctx.excMap.get(date);
  if (exc) return { isOpen: exc.isOpen, openTime: exc.openTime, closeTime: exc.closeTime, exceptionReason: exc.reason };
  const w = ctx.weeklyMap.get(weekdayOf(date));
  return w ? { isOpen: w.isOpen, openTime: w.openTime, closeTime: w.closeTime } : { isOpen: false, openTime: null, closeTime: null };
}

function bookingsOn(ctx: Ctx, date: string): ActiveBooking[] {
  const { start, end } = storeDayRangeUtc(date);
  return ctx.bookings.filter((b) => b.startsAt >= start && b.startsAt < end);
}

function slotsFor(ctx: Ctx, date: string, mode: Mode, now: Date, excludeAppointmentId?: string): Slot[] {
  return computeDaySlots({
    date,
    weekday: weekdayOf(date),
    hours: hoursFor(ctx, date),
    lubricators: ctx.lubricators,
    bookings: bookingsOn(ctx, date),
    now,
    minLeadMinutes: mode === "customer" ? CUSTOMER_MIN_LEAD_MINUTES : 0,
    excludeAppointmentId,
  });
}

export async function getDayAvailability(
  date: string,
  mode: Mode,
  opts: { excludeAppointmentId?: string; db?: Db; now?: Date } = {},
) {
  const ctx = await loadContext(opts.db ?? prisma, date, date);
  const hours = hoursFor(ctx, date);
  return { date, hours, slots: slotsFor(ctx, date, mode, opts.now ?? new Date(), opts.excludeAppointmentId) };
}

/** Resumo por dia para o calendário (quantos horários livres em cada data). */
export async function getCalendar(from: string, days: number, mode: Mode, excludeAppointmentId?: string) {
  const to = addDaysStr(from, days - 1);
  const ctx = await loadContext(prisma, from, to);
  const now = new Date();
  const out: { date: string; isOpen: boolean; availableSlots: number; reason?: string | null }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDaysStr(from, i);
    const hours = hoursFor(ctx, date);
    const slots = slotsFor(ctx, date, mode, now, excludeAppointmentId);
    out.push({ date, isOpen: hours.isOpen, availableSlots: slots.filter((s) => s.available).length, reason: hours.exceptionReason });
  }
  return out;
}

/**
 * Valida o horário e escolhe o lubrificador dentro de uma transação, sob
 * advisory lock do slot — duas reservas simultâneas no mesmo horário são
 * serializadas, e o índice único parcial é a última barreira.
 */
export async function reserveSlot(
  params: {
    startsAt: Date;
    mode: Mode;
    /** id específico, null/undefined = qualquer; "FULL_BLOCK" = bloquear horário inteiro */
    lubricatorId?: string | null | "FULL_BLOCK";
    excludeAppointmentId?: string;
  },
  /** Grava dentro da transação e devolve o id (sem `include`: ver comentário abaixo). */
  write: (tx: Prisma.TransactionClient, lubricatorId: string | null) => Promise<{ id: string }>,
): Promise<AppointmentWithRelations> {
  const { startsAt, mode } = params;
  if (startsAt.getUTCMinutes() !== 0 || startsAt.getUTCSeconds() !== 0 || startsAt.getUTCMilliseconds() !== 0) {
    throw new HttpError(422, "Os agendamentos são feitos apenas em horas cheias.");
  }
  const date = toStoreParts(startsAt).date;
  if (mode === "customer") {
    const limit = addDaysStr(toStoreParts(new Date()).date, BOOKING_WINDOW_DAYS);
    if (date > limit) throw new HttpError(422, `Agendamentos com até ${BOOKING_WINDOW_DAYS} dias de antecedência.`);
  }

  const { id } = await prisma.$transaction(
    async (tx) => {
      // Lock por slot (chave = hora desde epoch). Liberado ao fim da transação.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${Math.floor(startsAt.getTime() / 3_600_000)}::bigint)`;

      const { slots } = await getDayAvailability(date, mode, { db: tx, excludeAppointmentId: params.excludeAppointmentId });
      const slot = slots.find((s) => s.startsAt === startsAt.toISOString());
      if (!slot) throw new HttpError(422, "Horário fora do funcionamento da loja.");

      if (params.lubricatorId === "FULL_BLOCK") {
        if (slot.reason === "PAST") throw new HttpError(422, "Este horário já passou.");
        if (slot.reason === "BLOCKED") throw new HttpError(409, "Este horário já está bloqueado.");
        return write(tx, null);
      }

      if (!slot.available) {
        const msg: Record<string, string> = {
          PAST: "Este horário já passou.",
          LEAD_TIME: "Agendamentos online exigem no mínimo 4 horas de antecedência.",
          NO_STAFF: "Nenhum lubrificador em turno neste horário.",
          FULL: "Este horário acabou de ser preenchido. Escolha outro.",
          BLOCKED: "Este horário está indisponível.",
        };
        throw new HttpError(409, msg[slot.reason ?? "FULL"], "SLOT_UNAVAILABLE");
      }

      let chosen: string;
      if (params.lubricatorId) {
        if (!slot.freeLubricators.some((l) => l.id === params.lubricatorId)) {
          throw new HttpError(409, "O profissional escolhido não está disponível neste horário.", "LUBRICATOR_UNAVAILABLE");
        }
        chosen = params.lubricatorId;
      } else {
        const { start, end } = storeDayRangeUtc(date);
        const dayBookings = await tx.appointment.findMany({
          where: { status: "SCHEDULED", startsAt: { gte: start, lt: end },
            ...(params.excludeAppointmentId ? { NOT: { id: params.excludeAppointmentId } } : {}),
          },
          select: { id: true, lubricatorId: true, startsAt: true },
        });
        chosen = pickLubricator(slot.freeLubricators, dayBookings)!.id;
      }
      return write(tx, chosen);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 },
  );
  // Relações são carregadas após o commit: com driver adapters, um `include` dentro da
  // transação faz o Prisma disparar consultas concorrentes na mesma conexão do pg.
  return prisma.appointment.findUniqueOrThrow({ where: { id }, include: appointmentInclude });
}

/** Resolve códigos de serviço garantindo que a troca de óleo (padrão) esteja incluída. */
export async function resolveServiceIds(db: Db, codes: string[], ensureDefault = true): Promise<string[]> {
  const services = await db.service.findMany({ where: { active: true } });
  const wanted = new Set(codes);
  if (ensureDefault) services.filter((s) => s.isDefault).forEach((s) => wanted.add(s.code));
  const unknown = [...wanted].filter((c) => !services.some((s) => s.code === c));
  if (unknown.length) throw new HttpError(422, `Serviço inválido: ${unknown.join(", ")}`);
  return services.filter((s) => wanted.has(s.code)).map((s) => s.id);
}

/** Include padrão para exibir agendamentos. */
export const appointmentInclude = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  lubricator: { select: { id: true, name: true, photoUrl: true } },
  services: { include: { service: { select: { code: true, name: true } } } },
} satisfies Prisma.AppointmentInclude;

export type AppointmentWithRelations = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

export function serializeAppointment(a: AppointmentWithRelations) {
  return {
    id: a.id,
    type: a.type,
    status: a.status,
    startsAt: a.startsAt.toISOString(),
    customer: a.customer,
    lubricatorId: a.lubricatorId,
    walkInName: a.walkInName,
    walkInPhone: a.walkInPhone,
    lubricator: a.lubricator,
    vehicle: a.vehicleType
      ? { type: a.vehicleType, brand: a.vehicleBrand, model: a.vehicleModel, year: a.vehicleYear, engine: a.vehicleEngine }
      : null,
    prefersPetronas: a.prefersPetronas,
    wantsQuote: a.wantsQuote,
    notes: a.notes,
    services: a.services.map((s) => s.service),
    recordedKm: a.recordedKm,
    completedAt: a.completedAt?.toISOString() ?? null,
    canceledAt: a.canceledAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
  };
}

export type SerializedAppointment = ReturnType<typeof serializeAppointment>;
