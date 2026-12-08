"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Ban, Bike, CalendarCheck2, Car, ChevronLeft, ChevronRight, Clock, Coffee, Droplets, FileText, Filter, LayoutGrid, List, Lock, Plus, UserRound,
} from "lucide-react";
import { Avatar, Badge, Button, Card, cn, EmptyState, Input, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cap, fmtDateStr, fmtPhone, fmtTime, localDateOf, STATUS_LABEL } from "@/lib/format";
import type { SerializedAppointment, Slot } from "@/lib/types";
import { REFRESH_EVENT } from "./AdminShell";
import { AppointmentDetail } from "./AppointmentDetail";
import { ManualBlockModal } from "./ManualBlockModal";

export type AgendaLubricator = {
  id: string;
  name: string;
  photoUrl: string | null;
  shift: { startTime: string; endTime: string; breakStart: string | null; breakEnd: string | null } | null;
};

export type AgendaData = {
  date: string;
  hours: { isOpen: boolean; openTime: string | null; closeTime: string | null; exceptionReason?: string | null };
  slots: Slot[];
  lubricators: AgendaLubricator[];
  appointments: SerializedAppointment[];
};

const todayStr = () => localDateOf(new Date());
const shiftDate = (d: string, n: number) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
};

function cellState(l: AgendaLubricator, time: string): "off" | "break" | "on" {
  const s = l.shift;
  if (!s) return "off";
  const [h] = time.split(":").map(Number);
  const start = `${String(h).padStart(2, "0")}:00`;
  const end = `${String(h + 1).padStart(2, "0")}:00`;
  if (s.startTime > start || s.endTime < end) return "off";
  if (s.breakStart && s.breakEnd && s.breakStart < end && s.breakEnd > start) return "break";
  return "on";
}

export function AgendaBoard() {
  const [date, setDate] = useState(todayStr);
  const [data, setData] = useState<AgendaData | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<SerializedAppointment | null>(null);
  const [creating, setCreating] = useState<{ startsAt?: string; lubricatorId?: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Lubrificadores ocultos pelo filtro (novos cadastros aparecem por padrão). */
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [onlyOnShift, setOnlyOnShift] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<AgendaData>(`/api/admin/agenda?date=${date}`);
      setData(r);
      setSelected((sel) => (sel ? r.appointments.find((a) => a.id === sel.id) ?? sel : sel));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [date]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener(REFRESH_EVENT, onRefresh);
    const t = setInterval(() => { setNow(Date.now()); load(); }, 60_000);
    return () => { window.removeEventListener(REFRESH_EVENT, onRefresh); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    try {
      const v = localStorage.getItem("pt_agenda_view");
      if (v === "list" || v === "grid") setView(v);
      setHidden(new Set(JSON.parse(localStorage.getItem("pt_agenda_hidden") ?? "[]")));
      setOnlyOnShift(localStorage.getItem("pt_agenda_only_shift") === "1");
    } catch {}
  }, []);

  function saveHidden(next: Set<string>) {
    setHidden(next);
    try { localStorage.setItem("pt_agenda_hidden", JSON.stringify([...next])); } catch {}
  }
  function toggleOnlyOnShift() {
    setOnlyOnShift((v) => {
      try { localStorage.setItem("pt_agenda_only_shift", v ? "0" : "1"); } catch {}
      return !v;
    });
  }

  const allActive = useMemo(() => data?.appointments.filter((a) => a.status !== "CANCELED") ?? [], [data]);

  /** Todos os lubrificadores do dia (inclui inativos que ainda têm atendimento). */
  const allColumns = useMemo(() => {
    if (!data) return [];
    const cols = [...data.lubricators];
    const known = new Set(cols.map((c) => c.id));
    for (const a of allActive) {
      if (a.lubricator && !known.has(a.lubricator.id)) {
        known.add(a.lubricator.id);
        cols.push({ ...a.lubricator, shift: null });
      }
    }
    return cols;
  }, [data, allActive]);

  const apptCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of allActive) if (a.lubricatorId) m.set(a.lubricatorId, (m.get(a.lubricatorId) ?? 0) + 1);
    return m;
  }, [allActive]);

  const columns = useMemo(
    () => allColumns.filter((c) => !hidden.has(c.id) && (!onlyOnShift || c.shift || apptCount.has(c.id))),
    [allColumns, hidden, onlyOnShift, apptCount],
  );
  const visibleIds = useMemo(() => new Set(columns.map((c) => c.id)), [columns]);
  const filtering = columns.length !== allColumns.length;

  /** Bloqueios do horário inteiro (sem lubrificador) sempre aparecem. */
  const inFilter = useCallback((a: SerializedAppointment) => !a.lubricatorId || visibleIds.has(a.lubricatorId), [visibleIds]);
  const active = useMemo(() => allActive.filter(inFilter), [allActive, inFilter]);
  const canceled = useMemo(() => data?.appointments.filter((a) => a.status === "CANCELED" && inFilter(a)) ?? [], [data, inFilter]);

  const stats = useMemo(() => {
    const online = active.filter((a) => a.type === "ONLINE");
    return {
      total: active.filter((a) => a.lubricatorId !== null || a.type === "ONLINE").length,
      online: online.length,
      done: active.filter((a) => a.status === "COMPLETED").length,
      quotes: online.filter((a) => a.wantsQuote && a.status === "SCHEDULED").length,
      // vagas dos lubrificadores visíveis, respeitando a capacidade do horário
      free: data?.slots.reduce((n, s) => n + (s.available ? Math.min(s.remaining, s.freeLubricators.filter((l) => visibleIds.has(l.id)).length) : 0), 0) ?? 0,
    };
  }, [active, data, visibleIds]);

  return (
    <div className="mx-auto max-w-7xl">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="Dia anterior"><ChevronLeft className="size-4" /></Button>
          <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-9 w-40" />
          <Button variant="secondary" size="sm" onClick={() => setDate((d) => shiftDate(d, 1))} aria-label="Próximo dia"><ChevronRight className="size-4" /></Button>
          {date !== todayStr() && <Button variant="ghost" size="sm" onClick={() => setDate(todayStr())}>Hoje</Button>}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 ring-1 ring-gray-200">
            {(["grid", "list"] as const).map((v) => (
              <button key={v} onClick={() => { setView(v); try { localStorage.setItem("pt_agenda_view", v); } catch {} }}
                className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold", view === v ? "bg-ink-950 text-white" : "text-gray-500")}>
                {v === "grid" ? <><LayoutGrid className="size-3.5" /> Grade</> : <><List className="size-3.5" /> Lista</>}
              </button>
            ))}
          </div>
          <Button onClick={() => setCreating({})}><Plus className="size-4" /> Presencial / Bloqueio</Button>
        </div>
      </div>

      <h1 className="display mt-5 text-3xl text-ink-950">{cap(fmtDateStr(date, { weekday: "long", day: "2-digit", month: "long" }))}</h1>

      {/* Filtro por lubrificador */}
      {data && allColumns.length > 0 && (
        <div className="mt-4 flex flex-col gap-2 lg:flex-row lg:items-center">
          <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <Filter className="size-3.5" /> Lubrificadores
            <span className="normal-case tracking-normal text-gray-400">({columns.length} de {allColumns.length})</span>
          </span>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
            <button onClick={() => saveHidden(new Set())}
              className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition",
                hidden.size === 0 ? "bg-ink-950 text-white ring-ink-950" : "bg-white text-gray-600 ring-gray-300 hover:ring-gray-400")}>
              Todos
            </button>
            {allColumns.map((l) => {
              const on = !hidden.has(l.id);
              const count = apptCount.get(l.id) ?? 0;
              return (
                <button key={l.id}
                  onClick={() => { const n = new Set(hidden); if (on) n.add(l.id); else n.delete(l.id); saveHidden(n); }}
                  onDoubleClick={() => saveHidden(new Set(allColumns.filter((c) => c.id !== l.id).map((c) => c.id)))}
                  title="Clique para mostrar/ocultar · duplo clique para ver só este"
                  aria-pressed={on}
                  className={cn("flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-semibold ring-1 transition",
                    on ? "bg-brand-50 text-brand-900 ring-brand-300" : "bg-white text-gray-400 ring-gray-200 opacity-70 hover:opacity-100")}>
                  <Avatar src={l.photoUrl} name={l.name} size={24} className={cn(!on && "grayscale")} />
                  {l.name}
                  {count > 0 && <span className={cn("rounded-full px-1.5 text-[10px]", on ? "bg-brand-500 text-white" : "bg-gray-200 text-gray-500")}>{count}</span>}
                  {!l.shift && <span className="text-[10px] font-normal text-gray-400">folga</span>}
                </button>
              );
            })}
            <button onClick={toggleOnlyOnShift} aria-pressed={onlyOnShift}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition",
                onlyOnShift ? "bg-amber-100 text-amber-900 ring-amber-300" : "bg-white text-gray-600 ring-gray-300 hover:ring-gray-400")}>
              <Clock className="size-3.5" /> Só quem tem escala no dia
            </button>
          </div>
        </div>
      )}

      {/* Indicadores */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: "Atendimentos", value: stats.total },
          { label: "Online", value: stats.online },
          { label: "Concluídos", value: stats.done },
          { label: "Pedem orçamento", value: stats.quotes },
          { label: "Vagas livres", value: stats.free },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{s.label}</p>
            <p className="display mt-1 text-3xl text-ink-950">{data ? s.value : "–"}</p>
          </Card>
        ))}
      </div>

      <div className="mt-5">
        {!data ? (
          <div className="flex justify-center py-20"><Spinner /></div>
        ) : !data.hours.isOpen || data.slots.length === 0 ? (
          <EmptyState icon={<Lock className="size-8" />} title="Loja fechada nesta data">{data.hours.exceptionReason}</EmptyState>
        ) : columns.length === 0 ? (
          <EmptyState icon={<Filter className="size-8" />} title="Nenhum lubrificador selecionado no filtro">
            <button onClick={() => { saveHidden(new Set()); if (onlyOnShift) toggleOnlyOnShift(); }} className="font-semibold text-brand-700 hover:underline">Mostrar todos</button>
          </EmptyState>
        ) : view === "grid" ? (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="sticky left-0 z-10 w-20 bg-gray-50 p-3 text-left text-xs font-semibold uppercase text-gray-500">Hora</th>
                  {columns.map((l) => (
                    <th key={l.id} className="min-w-[200px] p-3 text-left">
                      <div className="flex items-center gap-2">
                        <Avatar src={l.photoUrl} name={l.name} size={32} />
                        <div>
                          <p className="font-bold">{l.name}</p>
                          <p className="text-xs font-normal text-gray-500">
                            {l.shift ? `${l.shift.startTime}–${l.shift.endTime}${l.shift.breakStart ? ` · int. ${l.shift.breakStart}–${l.shift.breakEnd}` : ""}` : "Sem turno hoje"}
                          </p>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.slots.map((slot) => {
                  const slotAppts = active.filter((a) => a.startsAt === slot.startsAt);
                  const fullBlock = slotAppts.find((a) => a.lubricatorId === null && a.type === "MANUAL_BLOCK");
                  const start = new Date(slot.startsAt).getTime();
                  const isNow = now >= start && now < start + 3600_000;
                  const past = start + 3600_000 <= now;
                  return (
                    <tr key={slot.startsAt} className={cn("border-b border-gray-100", isNow && "bg-brand-50/60", past && "opacity-60")}>
                      <td className={cn("sticky left-0 z-10 p-3 align-top", isNow ? "bg-brand-50" : "bg-white")}>
                        <span className="display text-xl">{slot.time}</span>
                        {isNow && <span className="block text-[10px] font-bold uppercase text-brand-700">Agora</span>}
                        <span className="block text-[10px] text-gray-400">{slot.capacity ? `cap. ${slot.capacity}` : "—"}</span>
                      </td>
                      {fullBlock ? (
                        <td colSpan={columns.length} className="p-2">
                          <button onClick={() => setSelected(fullBlock)} className="flex w-full items-center gap-2 rounded-xl bg-ink-950 p-3 text-left text-white racing-stripes">
                            <Ban className="size-4 text-brand-400" />
                            <span className="font-semibold">Horário bloqueado</span>
                            {fullBlock.notes && <span className="truncate text-gray-300">— {fullBlock.notes}</span>}
                          </button>
                        </td>
                      ) : (
                        columns.map((l) => {
                          const appt = slotAppts.find((a) => a.lubricatorId === l.id || a.lubricator?.id === l.id);
                          const st = cellState(l, slot.time);
                          return (
                            <td key={l.id} className="p-2 align-top">
                              {appt ? (
                                <ApptCard appt={appt} now={now} onClick={() => setSelected(appt)} />
                              ) : st === "break" ? (
                                <div className="flex h-full min-h-14 items-center gap-2 rounded-xl bg-amber-50 px-3 text-xs font-semibold text-amber-700"><Coffee className="size-3.5" /> Intervalo</div>
                              ) : st === "off" ? (
                                <div className="min-h-14 rounded-xl bg-gray-50 bg-[repeating-linear-gradient(-45deg,transparent_0_6px,rgb(0_0_0/0.03)_6px_12px)]" />
                              ) : past || slot.reason === "PAST" || slot.remaining === 0 ? (
                                <div className="flex min-h-14 items-center px-3 text-xs text-gray-400">{slot.remaining === 0 && !past ? "Capacidade máx." : ""}</div>
                              ) : (
                                <button onClick={() => setCreating({ startsAt: slot.startsAt, lubricatorId: l.id })}
                                  className="group flex min-h-14 w-full items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-200 text-xs font-semibold text-gray-400 transition hover:border-brand-400 hover:text-brand-700">
                                  <Plus className="size-3.5" /> Livre
                                </button>
                              )}
                            </td>
                          );
                        })
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        ) : (
          <div className="space-y-2">
            {active.length === 0 ? (
              <EmptyState icon={<CalendarCheck2 className="size-8" />} title={filtering ? "Nenhum atendimento para os lubrificadores filtrados" : "Nenhum atendimento neste dia"} />
            ) : (
              active.map((a) => <ApptCard key={a.id} appt={a} now={now} wide onClick={() => setSelected(a)} />)
            )}
          </div>
        )}

        {canceled.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer text-sm font-semibold text-gray-500">Cancelados no dia ({canceled.length})</summary>
            <div className="mt-2 space-y-2">
              {canceled.map((a) => <ApptCard key={a.id} appt={a} now={now} wide onClick={() => setSelected(a)} />)}
            </div>
          </details>
        )}
      </div>

      {selected && <AppointmentDetail appt={selected} onClose={() => setSelected(null)} onChanged={load} />}
      {creating && data && (
        <ManualBlockModal date={date} initial={creating} onClose={() => setCreating(null)} onCreated={() => { setCreating(null); load(); }} />
      )}
    </div>
  );
}

function ApptCard({ appt: a, onClick, now, wide }: { appt: SerializedAppointment; onClick: () => void; now: number; wide?: boolean }) {
  const start = new Date(a.startsAt).getTime();
  const soon = a.status === "SCHEDULED" && start - now <= 15 * 60_000 && start > now;
  const name = a.customer?.name ?? a.walkInName ?? (a.type === "MANUAL_BLOCK" ? "Bloqueio / presencial" : "Cliente");
  const VIcon = a.vehicle?.type === "MOTORCYCLE" ? Bike : Car;
  return (
    <button onClick={onClick}
      className={cn(
        "w-full rounded-xl border-l-4 p-3 text-left shadow-sm ring-1 transition hover:shadow-md",
        a.status === "COMPLETED" ? "border-emerald-500 bg-emerald-50/60 ring-emerald-100"
          : a.status === "CANCELED" ? "border-gray-300 bg-gray-50 opacity-70 ring-gray-200"
          : a.type === "MANUAL_BLOCK" ? "border-ink-950 bg-gray-50 ring-gray-200"
          : "border-brand-500 bg-white ring-gray-200",
        soon && "animate-pulse-ring",
      )}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate font-bold">
            {wide && <span className="display mr-1 text-lg text-brand-700">{fmtTime(a.startsAt)}</span>}
            {a.type === "MANUAL_BLOCK" ? <UserRound className="size-3.5 shrink-0 text-gray-500" /> : null}
            <span className="truncate">{name}</span>
          </p>
          {a.vehicle?.brand && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-gray-600">
              <VIcon className="size-3.5 shrink-0" /> {a.vehicle.brand} {a.vehicle.model} {a.vehicle.year ?? ""} {a.vehicle.engine ?? ""}
            </p>
          )}
          {(a.customer?.phone || a.walkInPhone) && <p className="text-xs text-gray-500">{fmtPhone(a.customer?.phone ?? a.walkInPhone)}</p>}
          {wide && a.lubricator && <p className="mt-1 text-xs text-gray-500">Lubrificador: {a.lubricator.name}</p>}
        </div>
        {a.status !== "SCHEDULED" && <Badge tone={a.status === "COMPLETED" ? "green" : "gray"}>{STATUS_LABEL[a.status]}</Badge>}
      </div>
      {(a.prefersPetronas || a.wantsQuote || a.services.length > 1) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {a.prefersPetronas && <Badge tone="brand"><Droplets className="size-3" /> Petronas</Badge>}
          {a.wantsQuote && <Badge tone="amber"><FileText className="size-3" /> Orçamento</Badge>}
          {a.services.filter((s) => s.code !== "OIL_CHANGE").map((s) => <Badge key={s.code}>{s.name.replace("Filtro de ", "F. ")}</Badge>)}
        </div>
      )}
    </button>
  );
}
