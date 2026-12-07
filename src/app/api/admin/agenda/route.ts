import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { handle, HttpError, json } from "@/lib/http";
import { appointmentInclude, getDayAvailability, serializeAppointment } from "@/lib/scheduling";
import { isValidDateStr, storeDayRangeUtc, storeToday, weekdayOf } from "@/lib/time";

export const dynamic = "force-dynamic";

/** GET /api/admin/agenda?date=YYYY-MM-DD — agenda completa do dia para o painel. */
export const GET = handle(async (req: Request) => {
  await requireAdmin();
  const date = new URL(req.url).searchParams.get("date") ?? storeToday();
  if (!isValidDateStr(date)) throw new HttpError(422, "Data inválida.");
  const { start, end } = storeDayRangeUtc(date);
  const weekday = weekdayOf(date);

  const [availability, appointments, lubricators] = await Promise.all([
    getDayAvailability(date, "admin"),
    prisma.appointment.findMany({
      where: { startsAt: { gte: start, lt: end } },
      include: appointmentInclude,
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
    }),
    prisma.lubricator.findMany({
      where: { active: true },
      include: { shifts: { where: { weekday } } },
      orderBy: { name: "asc" },
    }),
  ]);

  return json({
    date,
    hours: availability.hours,
    slots: availability.slots,
    lubricators: lubricators.map((l) => ({ id: l.id, name: l.name, photoUrl: l.photoUrl, shift: l.shifts[0] ?? null })),
    appointments: appointments.map(serializeAppointment),
  });
});
