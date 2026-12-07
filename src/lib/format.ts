/** Formatação compartilhada (cliente e servidor), sempre no fuso da loja. */
export const TZ = "America/Sao_Paulo";

export function fmtTime(iso: string | Date) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function fmtDateLong(iso: string | Date) {
  return cap(new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: TZ }).format(new Date(iso)));
}

export function fmtDateTime(iso: string | Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ,
  }).format(new Date(iso));
}

/** "YYYY-MM-DD" -> "seg., 14 de dez." (sem conversão de fuso: a data já é local) */
export function fmtDateStr(dateStr: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "2-digit", month: "short" }) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "YYYY-MM-DD" do instante no fuso da loja */
export function localDateOf(iso: string | Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function fmtPhone(digits: string | null | undefined) {
  if (!digits) return "";
  const d = digits.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digits;
}

export function whatsappLink(digits: string | null | undefined) {
  if (!digits) return null;
  const d = digits.replace(/\D/g, "");
  return `https://wa.me/${d.startsWith("55") ? d : `55${d}`}`;
}

export const VEHICLE_LABEL = { CAR: "Carro", MOTORCYCLE: "Moto" } as const;

export const STATUS_LABEL = { SCHEDULED: "Agendado", COMPLETED: "Concluído", CANCELED: "Cancelado" } as const;

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

export const REASON_LABEL: Record<string, string> = {
  PAST: "Encerrado",
  LEAD_TIME: "Antecedência mínima de 4h",
  NO_STAFF: "Sem profissional",
  FULL: "Lotado",
  BLOCKED: "Indisponível",
};

export function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
