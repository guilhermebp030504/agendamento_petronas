import path from "node:path";

/** Diretório das fotos enviadas (fora de /public para funcionar também após o build). */
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
