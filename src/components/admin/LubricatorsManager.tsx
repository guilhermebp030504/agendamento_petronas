"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Coffee, Pencil, Plus, Trash2, Upload, Users } from "lucide-react";
import { Avatar, Badge, Button, Card, cn, EmptyState, Field, Input, Modal, Spinner, Toggle } from "@/components/ui";
import { api } from "@/lib/api-client";
import { WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/format";

type Shift = { weekday: number; startTime: string; endTime: string; breakStart: string | null; breakEnd: string | null };
type Lubricator = { id: string; name: string; photoUrl: string | null; active: boolean; shifts: Shift[] };

export function LubricatorsManager() {
  const [list, setList] = useState<Lubricator[] | null>(null);
  const [editing, setEditing] = useState<Lubricator | "new" | null>(null);

  const load = useCallback(() => {
    api<{ lubricators: Lubricator[] }>("/api/admin/lubricators").then((r) => setList(r.lubricators)).catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="display text-3xl text-ink-950">Lubrificadores</h1>
        <Button onClick={() => setEditing("new")}><Plus className="size-4" /> Novo</Button>
      </div>
      <p className="mt-1 text-sm text-gray-500">A escala define quais horários aparecem no site. Até 2 atendimentos simultâneos por horário.</p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {!list ? <Spinner /> : list.length === 0 ? (
          <EmptyState icon={<Users className="size-8" />} title="Nenhum lubrificador cadastrado" />
        ) : list.map((l) => (
          <Card key={l.id} className={cn("p-5", !l.active && "opacity-60")}>
            <div className="flex items-center gap-4">
              <Avatar src={l.photoUrl} name={l.name} size={56} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{l.name}</p>
                <Badge tone={l.active ? "green" : "gray"}>{l.active ? "Ativo" : "Inativo"}</Badge>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEditing(l)}><Pencil className="size-4" /> Editar</Button>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px]">
              {WEEKDAYS_SHORT.map((d, i) => {
                const s = l.shifts.find((x) => x.weekday === i);
                return (
                  <div key={d} className={cn("rounded-lg p-1.5", s ? "bg-brand-50 text-brand-900" : "bg-gray-50 text-gray-400")}>
                    <p className="font-bold">{d}</p>
                    {s ? (
                      <>
                        <p>{s.startTime}</p>
                        <p>{s.endTime}</p>
                        {s.breakStart && <p className="mt-0.5 flex items-center justify-center gap-0.5 text-amber-700"><Coffee className="size-2.5" />{s.breakStart}</p>}
                      </>
                    ) : <p>folga</p>}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      {editing && (
        <LubricatorEditor lubricator={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      )}
    </div>
  );
}

type Row = { enabled: boolean; startTime: string; endTime: string; hasBreak: boolean; breakStart: string; breakEnd: string };

function LubricatorEditor({ lubricator, onClose, onSaved }: { lubricator: Lubricator | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(lubricator?.name ?? "");
  const [photoUrl, setPhotoUrl] = useState(lubricator?.photoUrl ?? "");
  const [active, setActive] = useState(lubricator?.active ?? true);
  const [rows, setRows] = useState<Row[]>(() =>
    WEEKDAYS.map((_, i) => {
      const s = lubricator?.shifts.find((x) => x.weekday === i);
      const def = i === 0 ? null : i === 6 ? { startTime: "08:00", endTime: "14:00" } : { startTime: "06:00", endTime: "14:00" };
      return {
        enabled: lubricator ? !!s : i >= 1 && i <= 5,
        startTime: s?.startTime ?? def?.startTime ?? "08:00",
        endTime: s?.endTime ?? def?.endTime ?? "14:00",
        hasBreak: lubricator ? !!s?.breakStart : i >= 1 && i <= 5,
        breakStart: s?.breakStart ?? "10:00",
        breakEnd: s?.breakEnd ?? "11:00",
      };
    }),
  );
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const upd = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<{ url: string }>("/api/admin/upload", { method: "POST", body: fd });
      setPhotoUrl(r.url);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const body = {
        name,
        photoUrl: photoUrl || null,
        active,
        shifts: rows.flatMap((r, weekday) => (r.enabled ? [{
          weekday, startTime: r.startTime, endTime: r.endTime,
          breakStart: r.hasBreak ? r.breakStart : null, breakEnd: r.hasBreak ? r.breakEnd : null,
        }] : [])),
      };
      const r = await api<{ upcomingAppointments?: number }>(lubricator ? `/api/admin/lubricators/${lubricator.id}` : "/api/admin/lubricators", {
        method: lubricator ? "PUT" : "POST",
        json: body,
      });
      toast.success("Lubrificador salvo.");
      if (r.upcomingAppointments) toast.info(`Há ${r.upcomingAppointments} agendamento(s) futuro(s) para este lubrificador. Confira se continuam dentro da escala.`);
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!lubricator || !confirm(`Remover ${lubricator.name}?`)) return;
    try {
      const r = await api<{ deactivated?: boolean }>(`/api/admin/lubricators/${lubricator.id}`, { method: "DELETE" });
      toast.success(r.deactivated ? "Lubrificador possui histórico e foi desativado." : "Lubrificador removido.");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Modal open onClose={onClose} title={lubricator ? "Editar lubrificador" : "Novo lubrificador"} size="lg">
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar src={photoUrl || null} name={name || "?"} size={72} />
          <div className="flex-1 space-y-2">
            <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Foto (URL)" hint="Cole uma URL ou envie um arquivo JPG/PNG/WEBP de até 2 MB.">
            <Input value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://… ou /uploads/…" />
          </Field>
          <div className="sm:mb-5">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button type="button" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}><Upload className="size-4" /> Enviar foto</Button>
          </div>
        </div>
        <Toggle checked={active} onChange={setActive} label="Ativo" description="Lubrificadores inativos não aparecem na agenda nem no site." />

        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Escala semanal</h3>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className={cn("rounded-xl border p-3", r.enabled ? "border-brand-200 bg-brand-50/40" : "border-gray-200")}>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex w-28 items-center gap-2 font-semibold">
                    <input type="checkbox" className="size-4 accent-brand-500" checked={r.enabled} onChange={(e) => upd(i, { enabled: e.target.checked })} />
                    {WEEKDAYS[i]}
                  </label>
                  {r.enabled ? (
                    <>
                      <div className="flex items-center gap-1.5 text-sm">
                        <Input type="time" step={1800} className="h-9 w-28" value={r.startTime} onChange={(e) => upd(i, { startTime: e.target.value })} />
                        <span className="text-gray-400">até</span>
                        <Input type="time" step={1800} className="h-9 w-28" value={r.endTime} onChange={(e) => upd(i, { endTime: e.target.value })} />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-amber-500" checked={r.hasBreak} onChange={(e) => upd(i, { hasBreak: e.target.checked })} />
                        <Coffee className="size-4 text-amber-600" /> Intervalo
                      </label>
                      {r.hasBreak && (
                        <div className="flex items-center gap-1.5 text-sm">
                          <Input type="time" step={1800} className="h-9 w-28" value={r.breakStart} onChange={(e) => upd(i, { breakStart: e.target.value })} />
                          <span className="text-gray-400">até</span>
                          <Input type="time" step={1800} className="h-9 w-28" value={r.breakEnd} onChange={(e) => upd(i, { breakEnd: e.target.value })} />
                        </div>
                      )}
                    </>
                  ) : <span className="text-sm text-gray-400">Folga</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-gray-100 pt-4">
          {lubricator ? <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={remove}><Trash2 className="size-4" /> Remover</Button> : <span />}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button loading={busy} onClick={save} disabled={name.trim().length < 2}>Salvar</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
