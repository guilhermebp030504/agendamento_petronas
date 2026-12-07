import { prisma } from "@/lib/db";
import { requireCustomer } from "@/lib/customer";
import { publishAdminEvent } from "@/lib/events";
import { fmtDateTime, VEHICLE_LABEL } from "@/lib/format";
import { handle, json, parseBody } from "@/lib/http";
import { appointmentInclude, reserveSlot, resolveServiceIds, serializeAppointment } from "@/lib/scheduling";
import { bookingSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

/** Agendamentos do cliente identificado (ativos primeiro, depois histórico). */
export const GET = handle(async () => {
  const customer = await requireCustomer();
  const list = await prisma.appointment.findMany({
    where: { customerId: customer.id, type: "ONLINE" },
    include: appointmentInclude,
    orderBy: { startsAt: "desc" },
    take: 50,
  });
  return json({ appointments: list.map(serializeAppointment) });
});

/** Cria um agendamento online. */
export const POST = handle(async (req: Request) => {
  const customer = await requireCustomer();
  const data = await parseBody(req, bookingSchema);
  const serviceIds = await resolveServiceIds(prisma, data.services);

  const created = await reserveSlot(
    { startsAt: new Date(data.startsAt), mode: "customer", lubricatorId: data.lubricatorId ?? null },
    (tx, lubricatorId) =>
      tx.appointment.create({
        data: {
          type: "ONLINE",
          customerId: customer.id,
          lubricatorId,
          startsAt: new Date(data.startsAt),
          vehicleType: data.vehicle.type,
          vehicleBrand: data.vehicle.brand,
          vehicleModel: data.vehicle.model,
          vehicleYear: data.vehicle.year,
          vehicleEngine: data.vehicle.engine,
          fipeCodes: data.vehicle.fipe ?? undefined,
          prefersPetronas: data.prefersPetronas,
          wantsQuote: data.wantsQuote,
          notes: data.notes || null,
          services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
        },
        include: appointmentInclude,
      }),
  );

  publishAdminEvent({
    type: "appointment.created",
    appointmentId: created.id,
    startsAt: created.startsAt.toISOString(),
    message: `Novo agendamento: ${customer.name} — ${VEHICLE_LABEL[data.vehicle.type]} ${data.vehicle.brand} ${data.vehicle.model} às ${fmtDateTime(created.startsAt)}`,
  });

  return json({ appointment: serializeAppointment(created) }, 201);
});
