import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { handle, json, parseBody } from "@/lib/http";
import { storeHoursSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  const hours = await prisma.storeHours.findMany({ orderBy: { weekday: "asc" } });
  return json({ hours });
});

export const PUT = handle(async (req: Request) => {
  await requireAdmin();
  const data = await parseBody(req, storeHoursSchema);
  await prisma.$transaction(
    data.map((h) => {
      const row = { isOpen: h.isOpen, openTime: h.isOpen ? h.openTime! : null, closeTime: h.isOpen ? h.closeTime! : null };
      return prisma.storeHours.upsert({ where: { weekday: h.weekday }, update: row, create: { weekday: h.weekday, ...row } });
    }),
  );
  publishAdminEvent({ type: "schedule.changed" });
  return json({ hours: await prisma.storeHours.findMany({ orderBy: { weekday: "asc" } }) });
});
