import "server-only";
import { getAdminSession } from "./auth";
import { HttpError } from "./http";

export async function requireAdmin() {
  const s = await getAdminSession();
  if (!s) throw new HttpError(401, "Sessão expirada. Faça login novamente.", "UNAUTHENTICATED");
  return s;
}

/** Limitador simples em memória para tentativas de login (por chave, ex.: IP+email). */
const g = globalThis as unknown as { __loginAttempts?: Map<string, number[]> };
const attempts = (g.__loginAttempts ??= new Map<string, number[]>());

export function assertLoginRate(key: string, max = 5, windowMs = 60_000) {
  const now = Date.now();
  const list = (attempts.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) throw new HttpError(429, "Muitas tentativas. Aguarde 1 minuto e tente novamente.");
  list.push(now);
  attempts.set(key, list);
}

export function resetLoginRate(key: string) {
  attempts.delete(key);
}
