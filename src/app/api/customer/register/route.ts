import { prisma } from "@/lib/db";
import { setCustomerSession } from "@/lib/auth";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { assertRateLimit, clientIp } from "@/lib/rate-limit";
import { customerRegisterSchema } from "@/lib/validators";

/** Cadastro do cliente (nome, e-mail e telefone). Já inicia a sessão. */
export const POST = handle(async (req: Request) => {
  assertRateLimit(`customer-register:${clientIp(req)}`, 5, 60_000);
  const data = await parseBody(req, customerRegisterSchema);

  const existing = await prisma.customer.findFirst({
    where: { OR: [{ email: data.email }, { phone: data.phone }] },
    select: { email: true },
  });
  if (existing) {
    const field = existing.email === data.email ? "email" : "phone";
    throw new HttpError(
      409,
      field === "email"
        ? "Este e-mail já está cadastrado. Entre usando seu e-mail ou telefone."
        : "Este telefone já está cadastrado. Entre usando seu e-mail ou telefone.",
      field === "email" ? "EMAIL_TAKEN" : "PHONE_TAKEN",
    );
  }

  const customer = await prisma.customer
    .create({ data, select: { id: true, name: true, email: true, phone: true } })
    .catch((e: { code?: string }) => {
      // Corrida entre dois cadastros simultâneos com o mesmo e-mail/telefone.
      if (e?.code === "P2002") throw new HttpError(409, "E-mail ou telefone já cadastrado. Entre usando um deles.", "ALREADY_REGISTERED");
      throw e;
    });
  await setCustomerSession(customer.id);
  return json({ customer }, 201);
});
