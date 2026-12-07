/** Assinatura/verificação de JWT (compatível com Edge runtime — usado no middleware). */
import { SignJWT, jwtVerify } from "jose";

export const ADMIN_COOKIE = "pt_admin";
export const CUSTOMER_COOKIE = "pt_customer";

export type AdminClaims = { sub: string; role: "admin"; name: string; email: string };
export type CustomerClaims = { sub: string; role: "customer" };

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_SECRET ausente ou muito curto (mínimo 32 caracteres).");
  return new TextEncoder().encode(s);
}

export async function signToken(claims: AdminClaims | CustomerClaims, expiresIn: string): Promise<string> {
  const { sub, ...rest } = claims;
  return new SignJWT(rest)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret());
}

export async function verifyToken<T extends AdminClaims | CustomerClaims>(
  token: string | undefined,
  role: T["role"],
): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.role !== role || !payload.sub) return null;
    return { ...(payload as object), sub: payload.sub } as T;
  } catch {
    return null;
  }
}
