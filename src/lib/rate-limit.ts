import "server-only";
import { HttpError } from "./http";

/** Limitador simples em memória (por processo). Para várias instâncias, use Redis. */
const g = globalThis as unknown as { __rateLimit?: Map<string, number[]> };
const hits = (g.__rateLimit ??= new Map<string, number[]>());

export function assertRateLimit(key: string, max: number, windowMs: number, message = "Muitas tentativas. Aguarde um pouco e tente novamente.") {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) throw new HttpError(429, message);
  list.push(now);
  hits.set(key, list);
}

export function resetRateLimit(key: string) {
  hits.delete(key);
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
