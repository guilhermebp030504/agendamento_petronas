import "server-only";
import { getCustomerSession } from "./auth";
import { prisma } from "./db";
import { HttpError } from "./http";

export async function requireCustomer() {
  const s = await getCustomerSession();
  if (!s) throw new HttpError(401, "Identifique-se para continuar.", "UNAUTHENTICATED");
  const customer = await prisma.customer.findUnique({ where: { id: s.sub } });
  if (!customer) throw new HttpError(401, "Sessão expirada. Identifique-se novamente.", "UNAUTHENTICATED");
  return customer;
}

/** Só permite excluir da contagem um agendamento do próprio cliente (remarcação). */
export async function ownAppointmentId(id: string | null): Promise<string | undefined> {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  const s = await getCustomerSession();
  if (!s) return undefined;
  const a = await prisma.appointment.findFirst({ where: { id, customerId: s.sub }, select: { id: true } });
  return a?.id;
}
