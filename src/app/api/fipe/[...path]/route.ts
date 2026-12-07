/**
 * Proxy da API pública da Tabela FIPE com cache em memória e timeout.
 * Rotas permitidas: {carros|motos}/marcas[/:id/modelos[/:id/anos]]
 * Se a FIPE estiver fora do ar, responde 503 e o front-end cai no preenchimento manual.
 */
import { handle, HttpError, json } from "@/lib/http";

const BASE = process.env.FIPE_API_URL || "https://parallelum.com.br/fipe/api/v1";
const ALLOWED = /^(carros|motos)\/marcas(\/\d+\/modelos(\/\d+\/anos)?)?$/;
const TTL = 1000 * 60 * 60 * 12;

const g = globalThis as unknown as { __fipeCache?: Map<string, { at: number; data: unknown }> };
const cache = (g.__fipeCache ??= new Map());

type Ctx = { params: Promise<{ path: string[] }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const path = (await params).path.join("/");
  if (!ALLOWED.test(path)) throw new HttpError(404, "Rota FIPE não suportada.");

  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return json(normalize(path, hit.data));

  try {
    const res = await fetch(`${BASE}/${path}`, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`FIPE ${res.status}`);
    const data = await res.json();
    cache.set(path, { at: Date.now(), data });
    return json(normalize(path, data));
  } catch {
    if (hit) return json(normalize(path, hit.data)); // cache vencido é melhor que nada
    throw new HttpError(503, "Tabela FIPE indisponível no momento. Preencha os dados manualmente.", "FIPE_UNAVAILABLE");
  }
});

type Item = { codigo: string | number; nome: string };

/** Normaliza para { items: [{ code, name }] } e, nos anos, extrai ano + combustível. */
function normalize(path: string, data: unknown) {
  const list: Item[] = Array.isArray(data) ? data : ((data as { modelos?: Item[] })?.modelos ?? []);
  const items = list.map((i) => ({ code: String(i.codigo), name: i.nome }));
  if (path.endsWith("/anos")) {
    return {
      items: items.map((i) => {
        const year = Number(i.code.split("-")[0]);
        return { ...i, year: year === 32000 ? new Date().getFullYear() : year, label: i.name.replace(/^32000/, "Zero KM") };
      }),
    };
  }
  return { items };
}
