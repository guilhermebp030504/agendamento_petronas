"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarOff, Plus, Save, Trash2 } from "lucide-react";
import { Button, Card, cn, Field, Input, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cap, fmtDateStr, WEEKDAYS } from "@/lib/format";

type Hours = { weekday: number; isOpen: boolean; openTime: string | null; closeTime: string | null };
type Exc = { date: string; isOpen: boolean; openTime: string | null; closeTime: string | null; reason: string | null };

export function SettingsManager() {
  const [hours, setHours] = useState<Hours[] | null>(null);
  const [exceptions, setExceptions] = useState<Exc[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [exc, setExc] = useState({ date: "", isOpen: false, openTime: "08:00", closeTime: "12:00", reason: "" });

  const load = useCallback(() => {
    api<{ hours: Hours[] }>("/api/admin/settings/hours").then((r) => {
      const map = new Map(r.hours.map((h) => [h.weekday, h]));
      setHours(WEEKDAYS.map((_, i) => map.get(i) ?? { weekday: i, isOpen: false, openTime: null, closeTime: null }));
    });
    api<{ exceptions: Exc[] }>("/api/admin/settings/exceptions").then((r) => setExceptions(r.exceptions));
  }, []);
  useEffect(load, [load]);

  const upd = (i: number, patch: Partial<Hours>) => setHours((h) => h!.map((x) => (x.weekday === i ? { ...x, ...patch } : x)));

  async function saveHours() {
    setSaving(true);
    try {
      await api("/api/admin/settings/hours", { method: "PUT", json: hours });
      toast.success("Horários de funcionamento salvos.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function addException(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/admin/settings/exceptions", { method: "POST", json: { ...exc, reason: exc.reason || undefined } });
      toast.success("Data especial salva.");
      setExc({ ...exc, date: "", reason: "" });
      load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function removeException(date: string) {
    try {
      await api(`/api/admin/settings/exceptions?date=${date}`, { method: "DELETE" });
      load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <section>
        <h1 className="display text-3xl text-ink-950">Horário de funcionamento</h1>
        <p className="mt-1 text-sm text-gray-500">Horários de hora em hora. O último horário agendável é 1h antes do fechamento. Ex.: fecha 22:00 → último às 21:00.</p>
        <Card className="mt-4 divide-y divide-gray-100">
          {!hours ? <div className="p-6"><Spinner /></div> : hours.map((h) => (
            <div key={h.weekday} className={cn("flex flex-wrap items-center gap-3 p-4", h.weekday === 6 && "bg-brand-50/50")}>
              <label className="flex w-32 items-center gap-2 font-semibold">
                <input type="checkbox" className="size-4 accent-brand-500" checked={h.isOpen}
                  onChange={(e) => upd(h.weekday, { isOpen: e.target.checked, openTime: h.openTime ?? "08:00", closeTime: h.closeTime ?? "14:00" })} />
                {WEEKDAYS[h.weekday]}
              </label>
              {h.isOpen ? (
                <div className="flex items-center gap-2 text-sm">
                  <Input type="time" step={3600} className="h-9 w-28" value={h.openTime ?? ""} onChange={(e) => upd(h.weekday, { openTime: e.target.value })} />
                  <span className="text-gray-400">às</span>
                  <Input type="time" step={3600} className="h-9 w-28" value={h.closeTime ?? ""} onChange={(e) => upd(h.weekday, { closeTime: e.target.value })} />
                </div>
              ) : <span className="text-sm text-gray-400">Fechado</span>}
              {h.weekday === 6 && <span className="ml-auto text-xs font-semibold text-brand-700">Sábado: horário especial</span>}
            </div>
          ))}
        </Card>
        <div className="mt-3 flex justify-end">
          <Button onClick={saveHours} loading={saving} disabled={!hours}><Save className="size-4" /> Salvar horários</Button>
        </div>
      </section>

      <section>
        <h2 className="display text-2xl text-ink-950">Feriados e datas especiais</h2>
        <p className="mt-1 text-sm text-gray-500">Sobrescrevem o horário semanal na data escolhida.</p>
        <Card className="mt-4 p-4">
          <form onSubmit={addException} className="grid items-end gap-3 sm:grid-cols-[auto_auto_1fr_auto]">
            <Field label="Data"><Input type="date" required value={exc.date} onChange={(e) => setExc({ ...exc, date: e.target.value })} /></Field>
            <Field label="Situação">
              <div className="flex h-11 items-center gap-3 text-sm">
                <label className="flex items-center gap-1.5"><input type="radio" className="accent-brand-500" checked={!exc.isOpen} onChange={() => setExc({ ...exc, isOpen: false })} /> Fechado</label>
                <label className="flex items-center gap-1.5"><input type="radio" className="accent-brand-500" checked={exc.isOpen} onChange={() => setExc({ ...exc, isOpen: true })} /> Horário especial</label>
              </div>
            </Field>
            <Field label="Motivo"><Input value={exc.reason} onChange={(e) => setExc({ ...exc, reason: e.target.value })} placeholder="Ex.: Natal" /></Field>
            <Button type="submit"><Plus className="size-4" /> Adicionar</Button>
            {exc.isOpen && (
              <div className="flex items-center gap-2 text-sm sm:col-span-4">
                <Input type="time" step={3600} className="h-9 w-28" value={exc.openTime} onChange={(e) => setExc({ ...exc, openTime: e.target.value })} />
                <span className="text-gray-400">às</span>
                <Input type="time" step={3600} className="h-9 w-28" value={exc.closeTime} onChange={(e) => setExc({ ...exc, closeTime: e.target.value })} />
              </div>
            )}
          </form>
        </Card>
        <div className="mt-3 space-y-2">
          {exceptions?.length === 0 && <p className="text-sm text-gray-500">Nenhuma data especial futura.</p>}
          {exceptions?.map((e) => (
            <Card key={e.date} className="flex items-center gap-3 p-3">
              <CalendarOff className="size-5 text-brand-600" />
              <div className="flex-1">
                <p className="font-semibold">{cap(fmtDateStr(e.date, { weekday: "long", day: "2-digit", month: "long", year: "numeric" }))}</p>
                <p className="text-sm text-gray-500">{e.isOpen ? `Aberto ${e.openTime}–${e.closeTime}` : "Fechado"}{e.reason ? ` · ${e.reason}` : ""}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => removeException(e.date)} aria-label="Remover"><Trash2 className="size-4 text-red-600" /></Button>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
