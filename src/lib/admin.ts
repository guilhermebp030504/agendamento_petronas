import "server-only";
import { getAdminSession } from "./auth";
import { HttpError } from "./http";
import { assertRateLimit, resetRateLimit } from "./rate-limit";

export async function requireAdmin() {
  const s = await getAdminSession();
  if (!s) throw new HttpError(401, "Sessão expirada. Faça login novamente.", "UNAUTHENTICATED");
  return s;
}

export function assertLoginRate(key: string) {
  assertRateLimit(`admin:${key}`, 5, 60_000, "Muitas tentativas. Aguarde 1 minuto e tente novamente.");
}

export function resetLoginRate(key: string) {
  resetRateLimit(`admin:${key}`);
}
