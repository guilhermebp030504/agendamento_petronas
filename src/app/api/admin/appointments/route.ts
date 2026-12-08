import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { appointmentInclude, reserveSlot, resolveServiceIds, serializeAppointment } from "@/lib/scheduling";
import { manualBlockSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

/**
 * Polling de segurança das notificações do painel.
 * ?since=ISO -> agendamentos ONLINE criados depois de `since`
 * ?upcomingMinutes=N -> agendamentos ativos que começam nos próximos N minutos
 */
export const GET = handle(async (req: Request) => {
  await requireAdmin();
  const url = new URL(req.url);
  const since = url.searchParams.get("since");
  const upcoming = Math.min(Number(url.searchParams.get("upcomingMinutes") ?? 0), 180);
  const sinceDate = since ? new Date(since) : null;
  if (sinceDate && Number.isNaN(sinceDate.getTime())) throw new HttpError(422, "Parâmetro since inválido.");
  const now = new Date();

  const [recent, soon] = await Promise.all([
    sinceDate
      ? prisma.appointment.findMany({
          where: { type: "ONLINE", createdAt: { gt: sinceDate } },
          include: appointmentInclude,
          orderBy: { createdAt: "asc" },
          take: 20,
        })
      : [],
    upcoming > 0
      ? prisma.appointment.findMany({
          where: { status: "SCHEDULED", lubricatorId: { not: null }, startsAt: { gt: now, lte: new Date(now.getTime() + upcoming * 60_000) } },
          include: appointmentInclude,
          orderBy: { startsAt: "asc" },
        })
      : [],
  ]);
  return json({ serverTime: now.toISOString(), recent: recent.map(serializeAppointment), upcoming: soon.map(serializeAppointment) });
});

/**
 * Atendimento presencial / bloqueio manual. Não aplica a carência de 4h.
 * lubricatorId: uuid específico | "auto" (atribui automaticamente) | null (bloqueia o horário inteiro).
 */
export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin();
  const data = await parseBody(req, manualBlockSchema);
  const startsAt = new Date(data.startsAt);
  const serviceIds = data.services?.length ? await resolveServiceIds(prisma, data.services, false) : [];
  const v = data.vehicle;

  const created = await reserveSlot(
    {
      startsAt,
      mode: "admin",
      lubricatorId: data.lubricatorId === null ? "FULL_BLOCK" : data.lubricatorId === "auto" ? null : data.lubricatorId,
    },
    (tx, lubricatorId) =>
      tx.appointment.create({
        data: {
          type: "MANUAL_BLOCK",
          lubricatorId,
          startsAt,
          createdByAdminId: admin.sub,
          walkInName: data.walkInName || null,
          walkInPhone: data.walkInPhone || null,
          vehicleType: v?.type ?? null,
          vehicleBrand: v?.brand || null,
          vehicleModel: v?.model || null,
          vehicleYear: v?.year ?? null,
          vehicleEngine: v?.engine || null,
          fipeCodes: v?.fipe ?? undefined,
          prefersPetronas: data.prefersPetronas ?? false,
          wantsQuote: data.wantsQuote ?? false,
          notes: data.notes || null,
          services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
        },
        select: { id: true },
      }),
  );

  publishAdminEvent({
    type: "block.created",
    appointmentId: created.id,
    startsAt: created.startsAt.toISOString(),
    message: `Bloqueio/presencial registrado para ${fmtDateTime(created.startsAt)}${created.lubricator ? ` (${created.lubricator.name})` : " (horário inteiro)"}`,
  });
  return json({ appointment: serializeAppointment(created) }, 201);
});
