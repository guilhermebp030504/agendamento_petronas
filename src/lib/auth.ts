import "server-only";
import { cookies } from "next/headers";
import {
  ADMIN_COOKIE,
  CUSTOMER_COOKIE,
  signToken,
  verifyToken,
  type AdminClaims,
  type CustomerClaims,
} from "./jwt";

const ADMIN_TTL_SECONDS = 60 * 60 * 12; // 12h
const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 dias

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function setAdminSession(admin: { id: string; name: string; email: string }) {
  const token = await signToken({ sub: admin.id, role: "admin", name: admin.name, email: admin.email }, `${ADMIN_TTL_SECONDS}s`);
  (await cookies()).set(ADMIN_COOKIE, token, { ...cookieBase, maxAge: ADMIN_TTL_SECONDS });
}

export async function getAdminSession(): Promise<AdminClaims | null> {
  return verifyToken<AdminClaims>((await cookies()).get(ADMIN_COOKIE)?.value, "admin");
}

export async function clearAdminSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function setCustomerSession(customerId: string) {
  const token = await signToken({ sub: customerId, role: "customer" }, `${CUSTOMER_TTL_SECONDS}s`);
  (await cookies()).set(CUSTOMER_COOKIE, token, { ...cookieBase, maxAge: CUSTOMER_TTL_SECONDS });
}

export async function getCustomerSession(): Promise<CustomerClaims | null> {
  return verifyToken<CustomerClaims>((await cookies()).get(CUSTOMER_COOKIE)?.value, "customer");
}

export async function clearCustomerSession() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}
