/**
 * Proxy da Tabela FIPE (API pública da Parallelum) com cache e proteção de cota.
 *
 * Rotas internas (estáveis para o front-end):
 *   /api/fipe/{carros|motos}/marcas
 *   /api/fipe/{carros|motos}/marcas/:marca/modelos
 *   /api/fipe/{carros|motos}/marcas/:marca/modelos/:modelo/anos
 *
 * Provedores, em ordem:
 *   1. v2  https://fipe.parallelum.com.br/api/v2  (token opcional em FIPE_API_TOKEN)
 *   2. v1  https://parallelum.com.br/fipe/api/v1  (fallback)
 *
 * A API gratuita é limitada por dia (500 req sem token / 1000 com token) e todo o
 * tráfego sai do IP do servidor; por isso o cache é longo (a tabela muda 1x/mês) e,
 * após um 429, deixamos de chamar o provedor por um tempo.
 * Se nada responder, devolve 503 e o front-end cai no preenchimento manual.
 */
import { handle, HttpError, json } from "@/lib/http";

const TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias
const RATE_LIMIT_COOLDOWN_MS = 1000 * 60 * 30; // 30 min sem chamar após 429
const TIMEOUT_MS = 6000;

const ROUTE = /^(carros|motos)\/marcas(?:\/(\d+)\/modelos(?:\/(\d+)\/anos)?)?$/;

type Item = { code: string; name: string };
type Kind = "carros" | "motos";
type Req = { kind: Kind; brand?: string; model?: string };

type Provider = {
  name: string;
  url: (r: Req) => string;
  headers: () => Record<string, string>;
  parse: (data: unknown) => Item[];
};

const toItems = (list: unknown): Item[] =>
  (Array.isArray(list) ? list : []).map((i: Record<string, unknown>) => ({
    code: String(i.code ?? i.codigo),
    name: String(i.name ?? i.nome),
  }));

const PROVIDERS: Provider[] = [
  {
    name: "v2",
    url: ({ kind, brand, model }) => {
      const base = (process.env.FIPE_API_V2_URL || "https://fipe.parallelum.com.br/api/v2").replace(/\/$/, "");
      let p = `${base}/${kind === "carros" ? "cars" : "motorcycles"}/brands`;
      if (brand) p += `/${brand}/models`;
      if (model) p += `/${model}/years`;
      return p;
    },
    headers: () => (process.env.FIPE_API_TOKEN ? { "X-Subscription-Token": process.env.FIPE_API_TOKEN } : {}),
    parse: toItems,
  },
  {
    name: "v1",
    url: ({ kind, brand, model }) => {
      const base = (process.env.FIPE_API_URL || "https://parallelum.com.br/fipe/api/v1").replace(/\/$/, "");
      let p = `${base}/${kind}/marcas`;
      if (brand) p += `/${brand}/modelos`;
      if (model) p += `/${model}/anos`;
      return p;
    },
    headers: () => ({}),
    // v1 devolve { modelos, anos } na lista de modelos
    parse: (d) => toItems(Array.isArray(d) ? d : (d as { modelos?: unknown })?.modelos),
  },
];

type State = { cache: Map<string, { at: number; items: Item[] }>; blockedUntil: Map<string, number> };
const g = globalThis as unknown as { __fipe?: State };
const state = (g.__fipe ??= { cache: new Map(), blockedUntil: new Map() });

async function fetchFrom(p: Provider, r: Req): Promise<Item[]> {
  const blocked = state.blockedUntil.get(p.name) ?? 0;
  if (Date.now() < blocked) throw new Error(`${p.name}: cota esgotada (aguardando)`);
  const res = await fetch(p.url(r), {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "application/json", ...p.headers() },
    cache: "no-store",
  });
  if (res.status === 429) {
    state.blockedUntil.set(p.name, Date.now() + RATE_LIMIT_COOLDOWN_MS);
    throw new Error(`${p.name}: 429 limite diário de requisições atingido`);
  }
  if (!res.ok) throw new Error(`${p.name}: HTTP ${res.status}`);
  const items = p.parse(await res.json());
  if (!items.length && !r.model) throw new Error(`${p.name}: resposta vazia`);
  return items;
}

type Ctx = { params: Promise<{ path: string[] }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const path = (await params).path.join("/");
  const m = path.match(ROUTE);
  if (!m) throw new HttpError(404, "Rota FIPE não suportada.");
  const r: Req = { kind: m[1] as Kind, brand: m[2], model: m[3] };

  const hit = state.cache.get(path);
  if (hit && Date.now() - hit.at < TTL_MS) return respond(r, hit.items);

  const errors: string[] = [];
  for (const p of PROVIDERS) {
    try {
      const items = await fetchFrom(p, r);
      state.cache.set(path, { at: Date.now(), items });
      return respond(r, items);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  console.warn(`[fipe] ${path} indisponível — ${errors.join(" | ")}`);
  if (hit) return respond(r, hit.items); // cache vencido é melhor que nada
  const limited = errors.some((e) => e.includes("429") || e.includes("cota"));
  throw new HttpError(
    503,
    limited
      ? "A consulta à Tabela FIPE atingiu o limite diário de requisições."
      : "A Tabela FIPE está indisponível no momento.",
    limited ? "FIPE_RATE_LIMITED" : "FIPE_UNAVAILABLE",
  );
});

/** { items: [{ code, name }] }; nos anos, extrai ano numérico e rótulo amigável. */
function respond(r: Req, items: Item[]) {
  const res = r.model
    ? {
        items: items.map((i) => {
          const year = Number(i.code.split("-")[0]);
          return { ...i, year: year === 32000 ? new Date().getFullYear() : year, label: i.name.replace(/^32000/, "Zero KM") };
        }),
      }
    : { items };
  return json(res);
}
