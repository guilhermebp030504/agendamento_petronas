import { handle, HttpError, json } from "@/lib/http";
import { BOOKING_WINDOW_DAYS, getCalendar } from "@/lib/scheduling";
import { isValidDateStr, storeToday } from "@/lib/time";
import { ownAppointmentId } from "@/lib/customer";

export const dynamic = "force-dynamic";

/** GET /api/availability/calendar?from=YYYY-MM-DD&days=N */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const today = storeToday();
  const from = url.searchParams.get("from") ?? today;
  if (!isValidDateStr(from)) throw new HttpError(422, "Data inválida.");
  const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? BOOKING_WINDOW_DAYS), 1), 62);
  const exclude = await ownAppointmentId(url.searchParams.get("exclude"));
  return json({ today, windowDays: BOOKING_WINDOW_DAYS, days: await getCalendar(from < today ? today : from, days, "customer", exclude) });
});
