/**
 * Motor de disponibilidade — funções PURAS (sem acesso a banco), testáveis.
 *
 * Um horário H (slot de 1h) está disponível quando:
 *  1. a loja está aberta em [H, H+1h);
 *  2. existe ao menos 1 lubrificador ativo com turno cobrindo [H, H+1h) e sem
 *     intervalo de almoço/descanso sobreposto;
 *  3. esse lubrificador não possui agendamento/bloqueio ativo no horário;
 *  4. a capacidade simultânea (máx. 2, limitada à escala) não foi atingida;
 *  5. não existe bloqueio do horário inteiro;
 *  6. (somente cliente) H >= agora + antecedência mínima (4h).
 */
import { minutesToTime, storeLocalToUtc, timeToMinutes } from "./time";

export const SLOT_MINUTES = 60;
export const MAX_SIMULTANEOUS = 2;
export const CUSTOMER_MIN_LEAD_MINUTES = 4 * 60;

export type DayHours = { isOpen: boolean; openTime: string | null; closeTime: string | null };

export type ShiftLike = {
  weekday: number;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
};

export type LubricatorLike = {
  id: string;
  name: string;
  photoUrl: string | null;
  active: boolean;
  shifts: ShiftLike[];
};

/** Agendamento/bloqueio ATIVO (status SCHEDULED). lubricatorId null = bloqueio do horário inteiro. */
export type ActiveBooking = { id: string; lubricatorId: string | null; startsAt: Date };

export type SlotUnavailableReason = "PAST" | "LEAD_TIME" | "NO_STAFF" | "FULL" | "BLOCKED";

export type PublicLubricator = { id: string; name: string; photoUrl: string | null };

export type Slot = {
  time: string; // "HH:mm" local
  startsAt: string; // ISO UTC
  available: boolean;
  /** Vagas restantes (0..MAX_SIMULTANEOUS) */
  remaining: number;
  /** Capacidade total do horário segundo a escala */
  capacity: number;
  freeLubricators: PublicLubricator[];
  reason?: SlotUnavailableReason;
};

export type ComputeDayInput = {
  date: string; // YYYY-MM-DD (local)
  weekday: number;
  hours: DayHours;
  lubricators: LubricatorLike[];
  bookings: ActiveBooking[];
  now: Date;
  /** Antecedência mínima em minutos (0 para o painel). */
  minLeadMinutes: number;
  /** Ignora este agendamento (ex.: remarcação do próprio cliente). */
  excludeAppointmentId?: string;
  maxSimultaneous?: number;
};

/** O lubrificador está em turno, fora do intervalo, durante [start, end) (minutos)? */
export function isOnDuty(shift: ShiftLike | undefined, start: number, end: number): boolean {
  if (!shift) return false;
  if (timeToMinutes(shift.startTime) > start || timeToMinutes(shift.endTime) < end) return false;
  if (shift.breakStart && shift.breakEnd) {
    const bs = timeToMinutes(shift.breakStart);
    const be = timeToMinutes(shift.breakEnd);
    if (bs < end && be > start) return false;
  }
  return true;
}

/** Horas de início (em minutos) de todos os slots de um dia, dado o funcionamento. */
export function slotStartsForHours(hours: DayHours): number[] {
  if (!hours.isOpen || !hours.openTime || !hours.closeTime) return [];
  const open = timeToMinutes(hours.openTime);
  const close = timeToMinutes(hours.closeTime);
  const first = Math.ceil(open / SLOT_MINUTES) * SLOT_MINUTES;
  const out: number[] = [];
  for (let s = first; s + SLOT_MINUTES <= close; s += SLOT_MINUTES) out.push(s);
  return out;
}

export function computeDaySlots(input: ComputeDayInput): Slot[] {
  const max = input.maxSimultaneous ?? MAX_SIMULTANEOUS;
  const leadLimit = input.now.getTime() + input.minLeadMinutes * 60_000;
  const activeLubs = input.lubricators.filter((l) => l.active);

  const bookingsByTime = new Map<number, ActiveBooking[]>();
  for (const b of input.bookings) {
    if (b.id === input.excludeAppointmentId) continue;
    const k = b.startsAt.getTime();
    const list = bookingsByTime.get(k) ?? [];
    list.push(b);
    bookingsByTime.set(k, list);
  }

  return slotStartsForHours(input.hours).map((startMin) => {
    const startsAt = storeLocalToUtc(input.date, Math.floor(startMin / 60), startMin % 60);
    const base = { time: minutesToTime(startMin), startsAt: startsAt.toISOString() };
    const endMin = startMin + SLOT_MINUTES;

    const onDuty = activeLubs.filter((l) =>
      isOnDuty(l.shifts.find((s) => s.weekday === input.weekday), startMin, endMin),
    );
    const capacity = Math.min(max, onDuty.length);
    const slotBookings = bookingsByTime.get(startsAt.getTime()) ?? [];
    const fullBlock = slotBookings.some((b) => b.lubricatorId === null);
    const busy = new Set(slotBookings.map((b) => b.lubricatorId).filter(Boolean) as string[]);
    const used = slotBookings.filter((b) => b.lubricatorId !== null).length;
    const remaining = fullBlock ? 0 : Math.max(0, capacity - used);
    const free = remaining > 0 ? onDuty.filter((l) => !busy.has(l.id)) : [];
    const freeLubricators = free.map(({ id, name, photoUrl }) => ({ id, name, photoUrl }));

    let reason: SlotUnavailableReason | undefined;
    if (startsAt.getTime() <= input.now.getTime()) reason = "PAST";
    else if (startsAt.getTime() < leadLimit) reason = "LEAD_TIME";
    else if (fullBlock) reason = "BLOCKED";
    else if (onDuty.length === 0) reason = "NO_STAFF";
    else if (remaining === 0 || freeLubricators.length === 0) reason = "FULL";

    return {
      ...base,
      available: !reason,
      remaining: freeLubricators.length > 0 ? Math.min(remaining, freeLubricators.length) : 0,
      capacity,
      freeLubricators,
      ...(reason ? { reason } : {}),
    };
  });
}

/**
 * Escolhe um lubrificador para "Qualquer profissional disponível":
 * o que tiver menos agendamentos ativos no dia (desempate pelo nome).
 */
export function pickLubricator(
  free: PublicLubricator[],
  dayBookings: ActiveBooking[],
): PublicLubricator | undefined {
  const load = new Map<string, number>();
  for (const b of dayBookings) if (b.lubricatorId) load.set(b.lubricatorId, (load.get(b.lubricatorId) ?? 0) + 1);
  return [...free].sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.name.localeCompare(b.name))[0];
}
