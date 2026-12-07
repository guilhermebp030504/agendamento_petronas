import { prisma } from "@/lib/db";
import { requireCustomer } from "@/lib/customer";
import { publishAdminEvent } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { appointmentInclude, reserveSlot, serializeAppointment } from "@/lib/scheduling";
import { rescheduleSchema } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

async function ownActive(id: string) {
  const customer = await requireCustomer();
  const appt = await prisma.appointment.findFirst({ where: { id, customerId: customer.id } }).catch(() => null);
  if (!appt) throw new HttpError(404, "Agendamento não encontrado.");
  if (appt.status !== "SCHEDULED") throw new HttpError(409, "Este agendamento não está mais ativo.");
  return { customer, appt };
}

/** Remarcar: troca horário/profissional na mesma transação (carência de 4h aplicada). */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { customer, appt } = await ownActive(id);
  const data = await parseBody(req, rescheduleSchema);
  const startsAt = new Date(data.startsAt);

  const updated = await reserveSlot(
    { startsAt, mode: "customer", lubricatorId: data.lubricatorId ?? null, excludeAppointmentId: appt.id },
    (tx, lubricatorId) =>
      tx.appointment.update({ where: { id: appt.id }, data: { startsAt, lubricatorId }, include: appointmentInclude }),
  );

  publishAdminEvent({
    type: "appointment.updated",
    appointmentId: appt.id,
    startsAt: updated.startsAt.toISOString(),
    message: `${customer.name} remarcou de ${fmtDateTime(appt.startsAt)} para ${fmtDateTime(updated.startsAt)}`,
  });
  return json({ appointment: serializeAppointment(updated) });
});

/** Cancelar (sem taxas/penalidades). */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { customer, appt } = await ownActive(id);
  const updated = await prisma.appointment.update({
    where: { id: appt.id },
    data: { status: "CANCELED", canceledAt: new Date() },
    include: appointmentInclude,
  });
  publishAdminEvent({
    type: "appointment.canceled",
    appointmentId: appt.id,
    startsAt: appt.startsAt.toISOString(),
    message: `${customer.name} cancelou o horário de ${fmtDateTime(appt.startsAt)}`,
  });
  return json({ appointment: serializeAppointment(updated) });
});
