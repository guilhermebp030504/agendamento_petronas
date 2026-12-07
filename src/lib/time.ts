import { TZDate } from "@date-fns/tz";

/** Fuso horário de operação da loja. Todas as regras de horário usam este fuso. */
export const STORE_TZ = process.env.STORE_TIMEZONE || "America/Sao_Paulo";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-4]):[0-5]\d$/;

export function isValidDateStr(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeStr(s: string): boolean {
  return TIME_RE.test(s) && timeToMinutes(s) <= 24 * 60;
}

/** "HH:mm" -> minutos desde 00:00 */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Dia da semana (0=domingo) de uma data "YYYY-MM-DD" (independe de fuso). */
export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Converte data local da loja + hora cheia em instante UTC. */
export function storeLocalToUtc(dateStr: string, hour: number, minute = 0): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, hour, minute, 0, STORE_TZ).getTime());
}

/** Partes locais (no fuso da loja) de um instante. */
export function toStoreParts(date: Date): { date: string; hour: number; minute: number; weekday: number } {
  const z = new TZDate(date.getTime(), STORE_TZ);
  const y = z.getFullYear();
  const mo = String(z.getMonth() + 1).padStart(2, "0");
  const d = String(z.getDate()).padStart(2, "0");
  return { date: `${y}-${mo}-${d}`, hour: z.getHours(), minute: z.getMinutes(), weekday: z.getDay() };
}

/** Data de hoje no fuso da loja ("YYYY-MM-DD"). */
export function storeToday(now = new Date()): string {
  return toStoreParts(now).date;
}

/** Soma dias a uma data "YYYY-MM-DD". */
export function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Intervalo UTC [início, fim) de um dia local da loja. */
export function storeDayRangeUtc(dateStr: string): { start: Date; end: Date } {
  return { start: storeLocalToUtc(dateStr, 0), end: storeLocalToUtc(addDaysStr(dateStr, 1), 0) };
}

/** Data "YYYY-MM-DD" -> Date UTC meia-noite (para colunas @db.Date). */
export function dateStrToDbDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export function dbDateToStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}
