"use client";
import { useEffect, useState } from "react";
import { Bike, Car, PencilLine, Search } from "lucide-react";
import { Combobox, type ComboItem } from "@/components/ui/Combobox";
import { cn, Field, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { VehicleData } from "@/lib/types";

type YearItem = ComboItem & { year: number; label: string };

/** Extrai motorização do nome do modelo FIPE, ex.: "Gol 1.0 Mi Total Flex 8V" -> "1.0" */
export function guessEngine(model: string): string {
  const m = model.match(/\b(\d\.\d)\b/) ?? model.match(/\b(\d{2,4})\s?(cc|cil)\b/i) ?? model.match(/\b(\d{3,4})\b/);
  return m ? (m[2] ? `${m[1]}cc` : m[1]) : "";
}

export function VehicleForm({ value, onChange, errors = {} }: { value: VehicleData; onChange: (v: VehicleData) => void; errors?: Record<string, string> }) {
  const [mode, setMode] = useState<"fipe" | "manual">(value.brand && !value.fipe?.modelCode ? "manual" : "fipe");
  const [fipeDown, setFipeDown] = useState<string | null>(null);
  const [brands, setBrands] = useState<ComboItem[]>([]);
  const [models, setModels] = useState<ComboItem[]>([]);
  const [years, setYears] = useState<YearItem[]>([]);
  const [loading, setLoading] = useState<"brands" | "models" | "years" | null>(null);
  const kind = value.type === "CAR" ? "carros" : "motos";
  const set = (patch: Partial<VehicleData>) => onChange({ ...value, ...patch });

  function failFipe(e?: unknown) {
    setFipeDown((e as Error)?.message || "A consulta à Tabela FIPE está indisponível no momento.");
    setMode("manual");
  }

  function retryFipe() {
    setFipeDown(null);
    onChange({ type: value.type, brand: "", model: "", year: "", engine: "" });
    setMode("fipe");
  }

  useEffect(() => {
    if (mode !== "fipe") return;
    setLoading("brands");
    api<{ items: ComboItem[] }>(`/api/fipe/${kind}/marcas`)
      .then((r) => setBrands(r.items))
      .catch(failFipe)
      .finally(() => setLoading(null));
  }, [kind, mode]);

  useEffect(() => {
    const b = value.fipe?.brandCode;
    if (mode !== "fipe" || !b) return setModels([]);
    setLoading("models");
    api<{ items: ComboItem[] }>(`/api/fipe/${kind}/marcas/${b}/modelos`)
      .then((r) => setModels(r.items))
      .catch(failFipe)
      .finally(() => setLoading(null));
  }, [kind, mode, value.fipe?.brandCode]);

  useEffect(() => {
    const { brandCode: b, modelCode: m } = value.fipe ?? {};
    if (mode !== "fipe" || !b || !m) return setYears([]);
    setLoading("years");
    api<{ items: YearItem[] }>(`/api/fipe/${kind}/marcas/${b}/modelos/${m}/anos`)
      .then((r) => setYears(r.items.map((i) => ({ ...i, name: i.label }))))
      .catch(failFipe)
      .finally(() => setLoading(null));
  }, [kind, mode, value.fipe?.brandCode, value.fipe?.modelCode]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {([["CAR", "Carro", Car], ["MOTORCYCLE", "Moto", Bike]] as const).map(([t, label, Icon]) => (
          <button
            key={t}
            type="button"
            onClick={() => t !== value.type && onChange({ type: t, brand: "", model: "", year: "", engine: "", fipe: undefined })}
            className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border-2 font-bold transition",
              value.type === t ? "border-brand-500 bg-ink-950 text-white" : "border-gray-200 bg-white hover:border-brand-300")}
          >
            <Icon className={cn("size-7", value.type === t && "text-brand-400")} /> {label}
          </button>
        ))}
      </div>

      {fipeDown && mode === "manual" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <span>{fipeDown} Você pode continuar preenchendo manualmente.</span>
          <button type="button" onClick={retryFipe} className="font-semibold text-amber-900 underline">Tentar a FIPE novamente</button>
        </div>
      )}

      {mode === "fipe" ? (
        <div className="space-y-4">
          <Field label="Marca / Fabricante" error={errors.brand}>
            <Combobox
              items={brands}
              loading={loading === "brands"}
              placeholder="Buscar marca…"
              value={value.fipe?.brandCode ? { code: value.fipe.brandCode, name: value.brand } : null}
              onChange={(b) => set({ brand: b?.name ?? "", model: "", year: "", engine: "", fipe: { brandCode: b?.code } })}
            />
          </Field>
          <Field label="Modelo" error={errors.model}>
            <Combobox
              items={models}
              loading={loading === "models"}
              disabled={!value.fipe?.brandCode}
              placeholder={value.fipe?.brandCode ? "Buscar modelo…" : "Selecione a marca primeiro"}
              value={value.fipe?.modelCode ? { code: value.fipe.modelCode, name: value.model } : null}
              onChange={(m) => set({ model: m?.name ?? "", engine: m ? guessEngine(m.name) : "", year: "", fipe: { brandCode: value.fipe?.brandCode, modelCode: m?.code } })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ano de fabricação" error={errors.year}>
              <Combobox
                items={years}
                loading={loading === "years"}
                disabled={!value.fipe?.modelCode}
                placeholder="Ano"
                value={value.fipe?.yearCode ? { code: value.fipe.yearCode, name: years.find((y) => y.code === value.fipe?.yearCode)?.name ?? value.year } : null}
                onChange={(y) => set({ year: y ? String((y as YearItem).year) : "", fipe: { ...value.fipe, yearCode: y?.code } })}
              />
            </Field>
            <Field label="Motorização" error={errors.engine} hint="Ex.: 1.0, 1.6, 2.0">
              <Input value={value.engine} onChange={(e) => set({ engine: e.target.value })} placeholder="1.6" />
            </Field>
          </div>
          <button type="button" onClick={() => setMode("manual")} className="flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
            <PencilLine className="size-4" /> Não encontrou seu veículo? Preencher manualmente
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Marca / Fabricante" error={errors.brand}>
              <Input value={value.brand} onChange={(e) => set({ brand: e.target.value, fipe: undefined })} placeholder={value.type === "CAR" ? "Ex.: Volkswagen" : "Ex.: Honda"} />
            </Field>
            <Field label="Modelo" error={errors.model}>
              <Input value={value.model} onChange={(e) => set({ model: e.target.value, fipe: undefined })} placeholder={value.type === "CAR" ? "Ex.: Gol" : "Ex.: CG 160"} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ano de fabricação" error={errors.year}>
              <Input inputMode="numeric" maxLength={4} value={value.year} onChange={(e) => set({ year: e.target.value.replace(/\D/g, "") })} placeholder="2020" />
            </Field>
            <Field label="Motorização" error={errors.engine} hint="Ex.: 1.0, 1.6, CR-V, 160cc">
              <Input value={value.engine} onChange={(e) => set({ engine: e.target.value })} placeholder="1.0" />
            </Field>
          </div>
          {!fipeDown && (
            <button type="button" onClick={retryFipe}
              className="flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
              <Search className="size-4" /> Buscar na Tabela FIPE
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function validateVehicle(v: VehicleData): Record<string, string> {
  const e: Record<string, string> = {};
  const y = Number(v.year);
  if (!v.brand.trim()) e.brand = "Informe a marca.";
  if (!v.model.trim()) e.model = "Informe o modelo.";
  if (!y || y < 1950 || y > new Date().getFullYear() + 1) e.year = "Ano inválido.";
  if (!v.engine.trim()) e.engine = "Informe a motorização.";
  return e;
}
