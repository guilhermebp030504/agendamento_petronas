import { z } from "zod";
import { isValidDateStr, isValidTimeStr } from "./time";

export const onlyDigits = (s: string) => s.replace(/\D/g, "");

export const dateStr = z.string().refine(isValidDateStr, "Data inválida (use AAAA-MM-DD).");
export const timeStr = z.string().refine(isValidTimeStr, "Horário inválido (use HH:mm).");

/**
 * Normaliza telefone brasileiro para só dígitos, sem o DDI 55.
 * Ex.: "+55 (11) 91234-5678" -> "11912345678"
 */
export function normalizePhone(v: string): string {
  const d = onlyDigits(v);
  return (d.length === 12 || d.length === 13) && d.startsWith("55") ? d.slice(2) : d;
}

const phoneSchema = z.string().transform(normalizePhone)
  .refine((p) => p.length === 10 || p.length === 11, "Telefone/WhatsApp inválido (inclua o DDD).");

/** Cadastro do cliente: nome, e-mail e telefone. */
export const customerRegisterSchema = z.object({
  name: z.string().trim().min(3, "Informe seu nome completo.").max(120)
    .refine((n) => n.split(/\s+/).length >= 2, "Informe nome e sobrenome."),
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(160),
  phone: phoneSchema,
});

/** Login do cliente: apenas e-mail OU telefone. */
export const customerLoginSchema = z.object({
  identifier: z.string().trim().min(1, "Informe seu e-mail ou telefone.").max(160),
}).transform(({ identifier }, ctx) => {
  if (identifier.includes("@")) {
    const email = identifier.toLowerCase();
    if (!z.string().email().safeParse(email).success) {
      ctx.addIssue({ code: "custom", message: "E-mail inválido." });
      return z.NEVER;
    }
    return { email } as { email: string; phone?: undefined };
  }
  const phone = normalizePhone(identifier);
  if (phone.length !== 10 && phone.length !== 11) {
    ctx.addIssue({ code: "custom", message: "Informe um e-mail ou telefone com DDD válido." });
    return z.NEVER;
  }
  return { phone } as { phone: string; email?: undefined };
});

const currentYear = new Date().getFullYear();

export const vehicleSchema = z.object({
  type: z.enum(["CAR", "MOTORCYCLE"], { message: "Selecione carro ou moto." }),
  brand: z.string().trim().min(1, "Informe a marca.").max(80),
  model: z.string().trim().min(1, "Informe o modelo.").max(120),
  year: z.coerce.number().int().min(1950, "Ano inválido.").max(currentYear + 1, "Ano inválido."),
  engine: z.string().trim().min(1, "Informe a motorização.").max(40),
  fipe: z.object({ brandCode: z.string(), modelCode: z.string(), yearCode: z.string().optional() }).partial().optional(),
});

export const bookingSchema = z.object({
  startsAt: z.string().datetime({ message: "Horário inválido." }),
  lubricatorId: z.string().uuid().nullable().optional(),
  vehicle: vehicleSchema,
  prefersPetronas: z.boolean(),
  wantsQuote: z.boolean(),
  services: z.array(z.string()).max(10).default([]),
  notes: z.string().trim().max(500).optional(),
});

export const rescheduleSchema = z.object({
  startsAt: z.string().datetime({ message: "Horário inválido." }),
  lubricatorId: z.string().uuid().nullable().optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  password: z.string().min(1, "Informe a senha."),
});

export const shiftSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startTime: timeStr,
    endTime: timeStr,
    breakStart: timeStr.nullable().optional(),
    breakEnd: timeStr.nullable().optional(),
  })
  .refine((s) => s.startTime < s.endTime, "O fim do turno deve ser depois do início.")
  .refine((s) => !!s.breakStart === !!s.breakEnd, "Informe início e fim do intervalo.")
  .refine(
    (s) => !s.breakStart || !s.breakEnd || (s.breakStart < s.breakEnd && s.breakStart >= s.startTime && s.breakEnd <= s.endTime),
    "O intervalo deve estar dentro do turno.",
  );

export const lubricatorSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(120),
  photoUrl: z.string().trim().max(500)
    .refine((u) => u === "" || u.startsWith("/") || /^https?:\/\//.test(u), "URL de foto inválida.")
    .nullable().optional(),
  active: z.boolean().default(true),
  shifts: z.array(shiftSchema).max(7)
    .refine((arr) => new Set(arr.map((s) => s.weekday)).size === arr.length, "Dia da semana repetido na escala."),
});

export const storeHoursSchema = z.array(
  z.object({
    weekday: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    openTime: timeStr.nullable().optional(),
    closeTime: timeStr.nullable().optional(),
  }).refine((h) => !h.isOpen || (h.openTime && h.closeTime && h.openTime < h.closeTime), "Horário de funcionamento inválido."),
).length(7);

export const storeExceptionSchema = z.object({
  date: dateStr,
  isOpen: z.boolean(),
  openTime: timeStr.nullable().optional(),
  closeTime: timeStr.nullable().optional(),
  reason: z.string().trim().max(120).optional(),
}).refine((h) => !h.isOpen || (h.openTime && h.closeTime && h.openTime < h.closeTime), "Horário especial inválido.");

export const manualBlockSchema = z.object({
  startsAt: z.string().datetime(),
  /** null = bloquear o horário inteiro; "auto" = atribuir automaticamente */
  lubricatorId: z.union([z.string().uuid(), z.literal("auto"), z.null()]),
  walkInName: z.string().trim().max(120).optional(),
  walkInPhone: z.string().transform(normalizePhone).optional(),
  vehicle: vehicleSchema.partial().optional(),
  services: z.array(z.string()).max(10).optional(),
  prefersPetronas: z.boolean().optional(),
  wantsQuote: z.boolean().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const completeSchema = z.object({
  recordedKm: z.coerce.number().int().min(0, "KM inválida.").max(5_000_000, "KM inválida."),
  /** Data/hora local da loja "YYYY-MM-DDTHH:mm" (input datetime-local) */
  completedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data/hora de execução inválida.").optional(),
});
