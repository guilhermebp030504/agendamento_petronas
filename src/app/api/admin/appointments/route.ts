import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { handle, json, parseBody } from "@/lib/http";
import { appointmentInclude, reserveSlot, resolveServiceIds, serializeAppointment } from "@/lib/scheduling";
import { manualBlockSchema } from "@/lib/validators";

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
          prefersPetronas: data.prefersPetronas ?? false,
          wantsQuote: data.wantsQuote ?? false,
          notes: data.notes || null,
          services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
        },
        include: appointmentInclude,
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
