"use client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Ban, Check, UserPlus } from "lucide-react";
import { Button, cn, Field, Input, Modal, Select, Spinner, Toggle } from "@/components/ui";
import { api } from "@/lib/api-client";
import { maskPhone } from "@/lib/format";
import type { ServiceItem, Slot, VehicleData } from "@/lib/types";
import { VehicleForm } from "@/components/booking/VehicleForm";

type Kind = "walkin" | "block";

/**
 * Registro rápido de atendimento presencial ou bloqueio de horário.
 * Reflete imediatamente na disponibilidade do site (sem carência de 4h).
 */
export function ManualBlockModal({ date, initial, onClose, onCreated }: {
  date: string;
  initial: { startsAt?: string; lubricatorId?: string };
  onClose: () => void;
  onCreated: () => void;
}) {
  const [kind, setKind] = useState<Kind>("walkin");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [startsAt, setStartsAt] = useState(initial.startsAt ?? "");
  const [lub, setLub] = useState<string>(initial.lubricatorId ?? "auto");
  const [form, setForm] = useState({ name: "", phone: "", notes: "" });
  const [vehicle, setVehicle] = useState<VehicleData>({ type: "CAR", brand: "", model: "", year: "", engine: "" });
  const [showVehicle, setShowVehicle] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set(["OIL_CHANGE"]));
  const [petronas, setPetronas] = useState(false);
  const [quote, setQuote] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ slots: Slot[] }>(`/api/admin/agenda?date=${date}`).then((r) => setSlots(r.slots)).catch((e) => toast.error(e.message));
    api<{ services: ServiceItem[] }>("/api/services").then((r) => setServices(r.services));
  }, [date]);

  const options = useMemo(() => (slots ?? []).filter((s) => s.reason !== "PAST" && s.reason !== "BLOCKED"), [slots]);
  const chosen = options.find((s) => s.startsAt === startsAt);
  const lubOptions = chosen?.freeLubricators ?? [];

  useEffect(() => {
    if (!chosen) return;
    if (lub !== "auto" && lub !== "ALL" && !lubOptions.some((l) => l.id === lub)) setLub("auto");
  }, [chosen, lub, lubOptions]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!startsAt) return toast.error("Escolha o horário.");
    const fullBlock = kind === "block" && lub === "ALL";
    if (!fullBlock && !chosen?.available) return toast.error("Não há lubrificador livre neste horário.");
    setBusy(true);
    try {
      const hasVehicle = kind === "walkin" && showVehicle && vehicle.brand.trim();
      await api("/api/admin/appointments", {
        method: "POST",
        json: {
          startsAt,
          lubricatorId: fullBlock ? null : lub === "ALL" ? "auto" : lub,
          walkInName: kind === "walkin" ? form.name || undefined : undefined,
          walkInPhone: kind === "walkin" && form.phone ? form.phone : undefined,
          vehicle: hasVehicle ? {
            type: vehicle.type, brand: vehicle.brand, model: vehicle.model || undefined,
            year: vehicle.year ? Number(vehicle.year) : undefined, engine: vehicle.engine || undefined,
            fipe: vehicle.fipe,
          } : undefined,
          services: kind === "walkin" ? [...selected] : undefined,
          prefersPetronas: kind === "walkin" ? petronas : undefined,
          wantsQuote: kind === "walkin" ? quote : undefined,
          notes: form.notes || undefined,
        },
      });
      toast.success(kind === "block" ? "Horário bloqueado." : "Atendimento presencial registrado.");
      onCreated();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: k === "phone" ? maskPhone(e.target.value) : e.target.value });

  return (
    <Modal open onClose={onClose} title="Presencial / Bloqueio" size="lg">
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
          {([["walkin", "Atendimento presencial", UserPlus], ["block", "Bloquear horário", Ban]] as const).map(([k, label, Icon]) => (
            <button type="button" key={k} onClick={() => { setKind(k); if (k === "walkin" && lub === "ALL") setLub("auto"); }}
              className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition", kind === k ? "bg-white shadow" : "text-gray-500")}>
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Horário">
            {!slots ? <div className="flex h-11 items-center"><Spinner /></div> : (
              <Select value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required>
                <option value="">Selecione</option>
                {options.map((s) => (
                  <option key={s.startsAt} value={s.startsAt}>
                    {s.time} — {s.available ? `${s.freeLubricators.length} livre(s)` : s.reason === "NO_STAFF" ? "sem escala" : "lotado"}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Lubrificador">
            <Select value={lub} onChange={(e) => setLub(e.target.value)}>
              <option value="auto">Automático (primeiro livre)</option>
              {lubOptions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              {kind === "block" && <option value="ALL">Todos — bloquear o horário inteiro</option>}
            </Select>
          </Field>
        </div>

        {kind === "walkin" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome do cliente (opcional)"><Input value={form.name} onChange={set("name")} /></Field>
              <Field label="Telefone (opcional)"><Input type="tel" value={form.phone} onChange={set("phone")} /></Field>
            </div>
            {showVehicle ? (
              <div className="rounded-2xl border border-gray-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink-700">Veículo</span>
                  <button type="button" className="text-xs font-semibold text-gray-500 hover:underline"
                    onClick={() => { setShowVehicle(false); setVehicle({ type: "CAR", brand: "", model: "", year: "", engine: "" }); }}>
                    Remover veículo
                  </button>
                </div>
                <VehicleForm value={vehicle} onChange={setVehicle} />
              </div>
            ) : (
              <button type="button" onClick={() => setShowVehicle(true)}
                className="w-full rounded-xl border-2 border-dashed border-gray-200 py-3 text-sm font-semibold text-gray-500 hover:border-brand-400 hover:text-brand-700">
                + Informar veículo (com busca na Tabela FIPE)
              </button>
            )}
            <div className="flex flex-wrap gap-2">
              {services.map((s) => {
                const on = selected.has(s.code);
                return (
                  <button type="button" key={s.code}
                    onClick={() => setSelected((p) => { const n = new Set(p); if (n.has(s.code)) n.delete(s.code); else n.add(s.code); return n; })}
                    className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-brand-500 text-white ring-brand-500" : "bg-white text-gray-600 ring-gray-300")}>
                    {on && <Check className="size-3" />} {s.name}
                  </button>
                );
              })}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Toggle checked={petronas} onChange={setPetronas} label="Prefere óleo Petronas" />
              <Toggle checked={quote} onChange={setQuote} label="Solicitou orçamento" />
            </div>
          </>
        )}

        <Field label={kind === "block" ? "Motivo (opcional)" : "Observações (opcional)"}>
          <Input value={form.notes} onChange={set("notes")} placeholder={kind === "block" ? "Ex.: manutenção do elevador" : ""} />
        </Field>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={busy} variant={kind === "block" ? "dark" : "primary"}>
            {kind === "block" ? <><Ban className="size-4" /> Bloquear</> : <><UserPlus className="size-4" /> Registrar</>}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
