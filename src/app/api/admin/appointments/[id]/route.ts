import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { appointmentInclude, reserveSlot, serializeAppointment } from "@/lib/scheduling";
import { storeLocalToUtc } from "@/lib/time";
import { completeSchema } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }).merge(completeSchema),
  z.object({ action: z.literal("cancel") }),
  z.object({
    action: z.literal("reschedule"),
    startsAt: z.string().datetime(),
    lubricatorId: z.string().uuid().nullable().optional(),
  }),
]);

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const appt = await prisma.appointment.findUnique({ where: { id } }).catch(() => null);
  if (!appt) throw new HttpError(404, "Agendamento não encontrado.");
  const body = await parseBody(req, actionSchema);

  if (body.action === "complete") {
    if (appt.status === "CANCELED") throw new HttpError(409, "Agendamento cancelado não pode ser concluído.");
    if (appt.type === "MANUAL_BLOCK" && !appt.lubricatorId) throw new HttpError(409, "Bloqueio de horário não pode ser concluído.");
    const completedAt = body.completedAt
      ? storeLocalToUtc(body.completedAt.slice(0, 10), Number(body.completedAt.slice(11, 13)), Number(body.completedAt.slice(14, 16)))
      : new Date();
    if (completedAt.getTime() > Date.now() + 5 * 60_000) throw new HttpError(422, "A data de execução não pode estar no futuro.");
    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: "COMPLETED", recordedKm: body.recordedKm, completedAt },
      include: appointmentInclude,
    });
    publishAdminEvent({ type: "appointment.completed", appointmentId: id, startsAt: appt.startsAt.toISOString() });
    return json({ appointment: serializeAppointment(updated) });
  }

  if (appt.status !== "SCHEDULED") throw new HttpError(409, "Este agendamento não está mais ativo.");

  if (body.action === "cancel") {
    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: "CANCELED", canceledAt: new Date() },
      include: appointmentInclude,
    });
    publishAdminEvent({ type: "appointment.canceled", appointmentId: id, startsAt: appt.startsAt.toISOString() });
    return json({ appointment: serializeAppointment(updated) });
  }

  const startsAt = new Date(body.startsAt);
  const updated = await reserveSlot(
    {
      startsAt,
      mode: "admin",
      // Bloqueio de horário inteiro continua sendo bloqueio inteiro ao ser movido.
      lubricatorId: appt.type === "MANUAL_BLOCK" && !appt.lubricatorId ? "FULL_BLOCK" : (body.lubricatorId ?? null),
      excludeAppointmentId: id,
    },
    (tx, lubricatorId) => tx.appointment.update({ where: { id }, data: { startsAt, lubricatorId }, include: appointmentInclude }),
  );
  publishAdminEvent({
    type: "appointment.updated",
    appointmentId: id,
    startsAt: updated.startsAt.toISOString(),
    message: `Agendamento movido para ${fmtDateTime(updated.startsAt)}`,
  });
  return json({ appointment: serializeAppointment(updated) });
});
