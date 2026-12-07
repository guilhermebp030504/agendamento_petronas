import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { assertLoginRate, resetLoginRate } from "@/lib/admin";
import { clearAdminSession, getAdminSession, setAdminSession } from "@/lib/auth";
import { handle, HttpError, json, parseBody } from "@/lib/http";
import { adminLoginSchema } from "@/lib/validators";

// Hash fixo para igualar o tempo de resposta quando o e-mail não existe.
const DUMMY_HASH = "$2b$12$PL.NeVOHV1xNHGj1RQb8T.oMjRIxXOyBy/st0TQ.9hfZFFrdzBYq2";

export const GET = handle(async () => json({ admin: await getAdminSession() }));

export const POST = handle(async (req: Request) => {
  const { email, password } = await parseBody(req, adminLoginSchema);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}:${email}`;
  assertLoginRate(key);

  const admin = await prisma.admin.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);
  if (!admin || !ok) throw new HttpError(401, "E-mail ou senha incorretos.");

  resetLoginRate(key);
  await setAdminSession(admin);
  return json({ admin: { id: admin.id, name: admin.name, email: admin.email } });
});

export const DELETE = handle(async () => {
  await clearAdminSession();
  return json({ ok: true });
});
