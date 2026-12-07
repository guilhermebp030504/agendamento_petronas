import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { dateStrToDbDate, dbDateToStr, isValidDateStr, storeToday } from "@/lib/time";
import { storeExceptionSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const ser = (e: { date: Date; isOpen: boolean; openTime: string | null; closeTime: string | null; reason: string | null }) => ({
  ...e,
  date: dbDateToStr(e.date),
});

/** Feriados / datas especiais a partir de hoje. */
export const GET = handle(async () => {
  await requireAdmin();
  const list = await prisma.storeHourException.findMany({
    where: { date: { gte: dateStrToDbDate(storeToday()) } },
    orderBy: { date: "asc" },
  });
  return json({ exceptions: list.map(ser) });
});

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const d = await parseBody(req, storeExceptionSchema);
  const row = {
    isOpen: d.isOpen,
    openTime: d.isOpen ? d.openTime! : null,
    closeTime: d.isOpen ? d.closeTime! : null,
    reason: d.reason || null,
  };
  const date = dateStrToDbDate(d.date);
  const e = await prisma.storeHourException.upsert({ where: { date }, update: row, create: { date, ...row } });
  publishAdminEvent({ type: "schedule.changed" });
  return json({ exception: ser(e) }, 201);
});

export const DELETE = handle(async (req: Request) => {
  await requireAdmin();
  const date = new URL(req.url).searchParams.get("date") ?? "";
  if (!isValidDateStr(date)) throw new HttpError(422, "Data inválida.");
  await prisma.storeHourException.delete({ where: { date: dateStrToDbDate(date) } });
  publishAdminEvent({ type: "schedule.changed" });
  return json({ ok: true });
});
