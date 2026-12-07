import { prisma } from "@/lib/db";
import { clearCustomerSession, getCustomerSession, setCustomerSession } from "@/lib/auth";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { customerLoginSchema } from "@/lib/validators";

/** Cliente identificado (ou null). */
export const GET = handle(async () => {
  const s = await getCustomerSession();
  if (!s) return json({ customer: null });
  const customer = await prisma.customer.findUnique({ where: { id: s.sub }, select: { id: true, name: true, email: true, phone: true } });
  return json({ customer });
});

/**
 * Login sem senha: cria o cadastro ou identifica o cliente existente.
 * Se o e-mail já existe, o telefone precisa conferir com o cadastro.
 */
export const POST = handle(async (req: Request) => {
  const data = await parseBody(req, customerLoginSchema);
  const existing = await prisma.customer.findUnique({ where: { email: data.email } });
  let customer;
  if (existing) {
    const norm = (p: string) => p.replace(/^55(?=\d{10,11}$)/, "");
    if (norm(existing.phone) !== norm(data.phone)) {
      throw new HttpError(403, "O telefone informado não confere com o cadastro deste e-mail.", "PHONE_MISMATCH");
    }
    customer = await prisma.customer.update({ where: { id: existing.id }, data: { name: data.name } });
  } else {
    customer = await prisma.customer.create({ data });
  }
  await setCustomerSession(customer.id);
  return json({ customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone } });
});

export const DELETE = handle(async () => {
  await clearCustomerSession();
  return json({ ok: true });
});
