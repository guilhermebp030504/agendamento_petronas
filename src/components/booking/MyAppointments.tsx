"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CalendarPlus, CalendarX2, Droplets, FileText, Gauge } from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, Modal, Spinner } from "@/components/ui";
import { DateSlotPicker } from "./DateSlotPicker";
import { LubricatorPicker } from "./LubricatorPicker";
import { api } from "@/lib/api-client";
import { fmtDateLong, fmtDateTime, fmtTime, STATUS_LABEL, VEHICLE_LABEL } from "@/lib/format";
import type { SerializedAppointment, Slot } from "@/lib/types";

export function MyAppointments() {
  const [list, setList] = useState<SerializedAppointment[] | null>(null);
  const [rescheduling, setRescheduling] = useState<SerializedAppointment | null>(null);
  const [canceling, setCanceling] = useState<SerializedAppointment | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ appointments: SerializedAppointment[] }>("/api/appointments")
      .then((r) => setList(r.appointments))
      .catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);

  if (!list) return <div className="flex justify-center py-20"><Spinner /></div>;

  const now = Date.now();
  const active = list.filter((a) => a.status === "SCHEDULED" && new Date(a.startsAt).getTime() > now - 3600_000)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const history = list.filter((a) => !active.includes(a));

  async function cancel() {
    if (!canceling) return;
    setBusy(true);
    try {
      await api(`/api/appointments/${canceling.id}`, { method: "DELETE" });
      toast.success("Agendamento cancelado.");
      setCanceling(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="display text-3xl text-ink-950 sm:text-4xl">Meus agendamentos</h1>
        <Link href="/agendar" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600">
          <CalendarPlus className="size-4" /> Novo
        </Link>
      </div>

      <section className="mt-6 space-y-3">
        {active.length === 0 ? (
          <EmptyState icon={<CalendarClock className="size-8" />} title="Nenhum agendamento ativo">
            <Link href="/agendar" className="font-semibold text-brand-700 hover:underline">Agende sua troca de óleo</Link>
          </EmptyState>
        ) : (
          active.map((a) => (
            <Card key={a.id} className="overflow-hidden">
              <div className="flex items-center gap-4 bg-ink-950 p-4 text-white">
                <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-500">
                  <span className="display text-2xl leading-none">{fmtTime(a.startsAt)}</span>
                </div>
                <div className="min-w-0">
                  <p className="font-bold">{fmtDateLong(a.startsAt)}</p>
                  {a.lubricator && (
                    <p className="mt-1 flex items-center gap-2 text-sm text-gray-300">
                      <Avatar src={a.lubricator.photoUrl} name={a.lubricator.name} size={22} /> {a.lubricator.name}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-2 p-4 text-sm">
                {a.vehicle && <p className="font-semibold">{VEHICLE_LABEL[a.vehicle.type]} · {a.vehicle.brand} {a.vehicle.model} ({a.vehicle.year}) · {a.vehicle.engine}</p>}
                <p className="text-gray-600">{a.services.map((s) => s.name).join(" · ")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {a.prefersPetronas && <Badge tone="brand"><Droplets className="size-3" /> Óleo Petronas</Badge>}
                  {a.wantsQuote && <Badge tone="amber"><FileText className="size-3" /> Orçamento prévio</Badge>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-gray-100 p-3">
                <Button variant="secondary" onClick={() => setRescheduling(a)}><CalendarClock className="size-4" /> Remarcar</Button>
                <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setCanceling(a)}><CalendarX2 className="size-4" /> Cancelar</Button>
              </div>
            </Card>
          ))
        )}
      </section>

      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Histórico</h2>
          <Card className="divide-y divide-gray-100">
            {history.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-semibold">{fmtDateTime(a.startsAt)}</p>
                  <p className="text-gray-500">{a.vehicle ? `${a.vehicle.brand} ${a.vehicle.model}` : ""}</p>
                  {a.recordedKm != null && <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500"><Gauge className="size-3" /> {a.recordedKm.toLocaleString("pt-BR")} km</p>}
                </div>
                <Badge tone={a.status === "COMPLETED" ? "green" : a.status === "CANCELED" ? "red" : "gray"}>{STATUS_LABEL[a.status]}</Badge>
              </div>
            ))}
          </Card>
        </section>
      )}

      <Modal open={!!canceling} onClose={() => setCanceling(null)} title="Cancelar agendamento">
        <p className="text-gray-600">
          Deseja cancelar o horário de <b >{canceling && fmtDateLong(canceling.startsAt)}</b> às <b>{canceling && fmtTime(canceling.startsAt)}</b>? Não há nenhuma taxa ou penalidade.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => setCanceling(null)}>Manter</Button>
          <Button variant="danger" loading={busy} onClick={cancel}>Cancelar horário</Button>
        </div>
      </Modal>

      {rescheduling && (
        <RescheduleModal appt={rescheduling} onClose={() => setRescheduling(null)} onDone={() => { setRescheduling(null); load(); }} />
      )}
    </div>
  );
}

function RescheduleModal({ appt, onClose, onDone }: { appt: SerializedAppointment; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [lub, setLub] = useState<string | null>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  async function save() {
    if (!slot) return;
    setBusy(true);
    try {
      await api(`/api/appointments/${appt.id}`, { method: "PATCH", json: { startsAt: slot.startsAt, lubricatorId: lub } });
      toast.success("Horário remarcado!");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
      setStep(0);
      setSlot(null);
      setReloadKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={step === 0 ? "Novo horário" : "Profissional"} size="lg">
      <p className="mb-4 text-sm text-gray-500">Atual: <span >{fmtDateLong(appt.startsAt)}</span> às {fmtTime(appt.startsAt)}</p>
      {step === 0 ? (
        <DateSlotPicker excludeId={appt.id} date={date} slot={slot} reloadKey={reloadKey} onChange={(d, s) => { setDate(d); setSlot(s); }} />
      ) : (
        slot && <LubricatorPicker slot={slot} value={lub} onChange={setLub} />
      )}
      <div className="mt-6 flex justify-end gap-3">
        {step === 1 && <Button variant="secondary" onClick={() => setStep(0)}>Voltar</Button>}
        {step === 0 ? (
          <Button disabled={!slot} onClick={() => { setLub(slot?.freeLubricators.some((l) => l.id === appt.lubricator?.id) ? appt.lubricator!.id : null); setStep(1); }}>Continuar</Button>
        ) : (
          <Button loading={busy} onClick={save}>Confirmar remarcação</Button>
        )}
      </div>
    </Modal>
  );
}
