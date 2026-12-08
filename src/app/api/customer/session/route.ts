import { prisma } from "@/lib/db";
import { clearCustomerSession, getCustomerSession, setCustomerSession } from "@/lib/auth";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { assertRateLimit, clientIp } from "@/lib/rate-limit";
import { customerLoginSchema } from "@/lib/validators";

const publicCustomer = { id: true, name: true, email: true, phone: true } as const;

/** Cliente identificado (ou null). */
export const GET = handle(async () => {
  const s = await getCustomerSession();
  if (!s) return json({ customer: null });
  const customer = await prisma.customer.findUnique({ where: { id: s.sub }, select: publicCustomer });
  return json({ customer });
});

/** Login sem senha: apenas e-mail OU telefone de um cadastro existente. */
export const POST = handle(async (req: Request) => {
  assertRateLimit(`customer-login:${clientIp(req)}`, 10, 60_000);
  const { email, phone } = await parseBody(req, customerLoginSchema);
  const customer = await prisma.customer.findUnique({
    where: email ? { email } : { phone: phone! },
    select: publicCustomer,
  });
  if (!customer) {
    throw new HttpError(
      404,
      email ? "Não encontramos cadastro com este e-mail." : "Não encontramos cadastro com este telefone.",
      "CUSTOMER_NOT_FOUND",
    );
  }
  await setCustomerSession(customer.id);
  return json({ customer });
});

export const DELETE = handle(async () => {
  await clearCustomerSession();
  return json({ ok: true });
});
