import { ownAppointmentId } from "@/lib/customer";
import { handle, HttpError, json } from "@/lib/http";
import { getDayAvailability } from "@/lib/scheduling";
import { isValidDateStr } from "@/lib/time";

export const dynamic = "force-dynamic";

/** GET /api/availability?date=YYYY-MM-DD[&exclude=appointmentId] — horários para o cliente (carência de 4h). */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? "";
  if (!isValidDateStr(date)) throw new HttpError(422, "Data inválida.");
  const exclude = await ownAppointmentId(url.searchParams.get("exclude"));
  const result = await getDayAvailability(date, "customer", { excludeAppointmentId: exclude });
  return json(result);
});
