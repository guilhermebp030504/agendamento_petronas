import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Route = typeof import("@/app/api/fipe/[...path]/route");

const call = async (mod: Route, path: string) => {
  const res = await mod.GET(new Request(`http://x/api/fipe/${path}`), { params: Promise.resolve({ path: path.split("/") }) });
  return { status: res.status, body: await res.json() };
};

const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });

let mod: Route;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.resetModules();
  delete (globalThis as { __fipe?: unknown }).__fipe; // zera cache entre testes
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mod = await import("@/app/api/fipe/[...path]/route");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.FIPE_API_TOKEN;
});

describe("proxy FIPE", () => {
  it("usa a v2 (cars/motorcycles, code/name) e envia o token quando configurado", async () => {
    process.env.FIPE_API_TOKEN = "tok123";
    fetchMock.mockResolvedValueOnce(ok([{ code: "23", name: "VW - VolksWagen" }]));
    const r = await call(mod, "motos/marcas");
    expect(r.body.items).toEqual([{ code: "23", name: "VW - VolksWagen" }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://fipe.parallelum.com.br/api/v2/motorcycles/brands");
    expect(init.headers["X-Subscription-Token"]).toBe("tok123");
  });

  it("anos: extrai ano numérico e trata Zero KM", async () => {
    fetchMock.mockResolvedValueOnce(ok([{ code: "2022-3", name: "2022 Diesel" }, { code: "32000-1", name: "32000 Gasolina" }]));
    const r = await call(mod, "carros/marcas/23/modelos/5585/anos");
    expect(fetchMock.mock.calls[0][0]).toBe("https://fipe.parallelum.com.br/api/v2/cars/brands/23/models/5585/years");
    expect(r.body.items[0]).toMatchObject({ code: "2022-3", year: 2022, label: "2022 Diesel" });
    expect(r.body.items[1]).toMatchObject({ year: new Date().getFullYear(), label: "Zero KM Gasolina" });
  });

  it("cai para a v1 (codigo/nome, modelos em objeto) quando a v2 falha", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(ok({ modelos: [{ codigo: 5585, nome: "Gol 1.0" }], anos: [] }));
    const r = await call(mod, "carros/marcas/23/modelos");
    expect(fetchMock.mock.calls[1][0]).toBe("https://parallelum.com.br/fipe/api/v1/carros/marcas/23/modelos");
    expect(r.body.items).toEqual([{ code: "5585", name: "Gol 1.0" }]);
  });

  it("429 em todos: responde 503 FIPE_RATE_LIMITED e para de chamar o provedor", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 429 }));
    const r1 = await call(mod, "carros/marcas");
    expect(r1.status).toBe(503);
    expect(r1.body.code).toBe("FIPE_RATE_LIMITED");
    expect(fetchMock).toHaveBeenCalledTimes(2); // v2 + v1
    await call(mod, "carros/marcas/1/modelos");
    expect(fetchMock).toHaveBeenCalledTimes(2); // em pausa: nenhuma chamada nova
  });

  it("serve do cache sem nova requisição", async () => {
    fetchMock.mockResolvedValueOnce(ok([{ code: "1", name: "Honda" }]));
    await call(mod, "motos/marcas");
    const r = await call(mod, "motos/marcas");
    expect(r.body.items[0].name).toBe("Honda");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejeita rotas fora do padrão", async () => {
    expect((await call(mod, "caminhoes/marcas")).status).toBe(404);
  });
});
