import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { lubricatorSchema } from "@/lib/validators";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Atualiza dados e escala. Alterar a escala não cancela agendamentos já
 * existentes — a resposta informa quantos ficaram fora do novo turno para
 * que o operador os remaneje.
 */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const data = await parseBody(req, lubricatorSchema);
  const exists = await prisma.lubricator.findUnique({ where: { id } }).catch(() => null);
  if (!exists) throw new HttpError(404, "Lubrificador não encontrado.");

  const lubricator = await prisma.$transaction(async (tx) => {
    await tx.lubricatorShift.deleteMany({ where: { lubricatorId: id } });
    return tx.lubricator.update({
      where: { id },
      data: {
        name: data.name,
        photoUrl: data.photoUrl || null,
        active: data.active,
        shifts: {
          create: data.shifts.map((s) => ({ ...s, breakStart: s.breakStart || null, breakEnd: s.breakEnd || null })),
        },
      },
      include: { shifts: { orderBy: { weekday: "asc" } } },
    });
  });

  const upcoming = await prisma.appointment.count({
    where: { lubricatorId: id, status: "SCHEDULED", startsAt: { gte: new Date() } },
  });
  publishAdminEvent({ type: "schedule.changed" });
  return json({ lubricator, upcomingAppointments: upcoming });
});

/** Exclui se não houver histórico; caso contrário, apenas desativa. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  await requireAdmin();
  const { id } = await params;
  const upcoming = await prisma.appointment.count({ where: { lubricatorId: id, status: "SCHEDULED", startsAt: { gte: new Date() } } });
  if (upcoming > 0) {
    throw new HttpError(409, `Este lubrificador possui ${upcoming} agendamento(s) futuro(s). Remaneje-os antes de remover.`);
  }
  const history = await prisma.appointment.count({ where: { lubricatorId: id } });
  if (history > 0) {
    await prisma.lubricator.update({ where: { id }, data: { active: false } });
    publishAdminEvent({ type: "schedule.changed" });
    return json({ deactivated: true });
  }
  await prisma.lubricator.delete({ where: { id } });
  publishAdminEvent({ type: "schedule.changed" });
  return json({ deleted: true });
});
