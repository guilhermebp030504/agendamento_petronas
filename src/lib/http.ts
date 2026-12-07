import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export async function parseBody<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Corpo da requisição inválido.");
  }
  return schema.parse(raw);
}

/** Envolve um handler convertendo erros conhecidos em respostas JSON. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, code: err.code }, err.status);
      if (err instanceof ZodError) {
        return json({ error: err.issues[0]?.message ?? "Dados inválidos.", issues: err.issues }, 422);
      }
      const prismaCode = (err as { code?: string })?.code;
      if (prismaCode === "P2002") return json({ error: "Este horário acabou de ser preenchido. Escolha outro.", code: "SLOT_TAKEN" }, 409);
      if (prismaCode === "P2025") return json({ error: "Registro não encontrado." }, 404);
      console.error(err);
      return json({ error: "Erro interno. Tente novamente." }, 500);
    }
  };
}
