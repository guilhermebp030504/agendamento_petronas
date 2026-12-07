import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireAdmin } from "@/lib/admin";
import { handle, HttpError, json } from "@/lib/http";
import { UPLOAD_DIR } from "@/lib/uploads";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Upload de foto do lubrificador (multipart, campo "file"). Retorna a URL pública. */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(422, "Envie um arquivo de imagem.");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(422, "Formato não suportado. Use JPG, PNG ou WEBP.");
  if (file.size > MAX_BYTES) throw new HttpError(422, "Imagem muito grande (máximo 2 MB).");

  const buf = Buffer.from(await file.arrayBuffer());
  // Confere a assinatura do arquivo (magic bytes), não só o content-type informado.
  const sig = buf.subarray(0, 12);
  const valid =
    (ext === "jpg" && sig[0] === 0xff && sig[1] === 0xd8) ||
    (ext === "png" && sig.subarray(0, 4).toString("hex") === "89504e47") ||
    (ext === "webp" && sig.subarray(0, 4).toString() === "RIFF" && sig.subarray(8, 12).toString() === "WEBP");
  if (!valid) throw new HttpError(422, "Arquivo de imagem inválido.");

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return json({ url: `/uploads/${name}` }, 201);
});
