"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Droplets, FileText, Gauge, MessageCircle, XCircle } from "lucide-react";
import { Avatar, Badge, Button, cn, Field, Input, Modal, Select, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fmtDateLong, fmtDateTime, fmtPhone, fmtTime, localDateOf, STATUS_LABEL, VEHICLE_LABEL, whatsappLink } from "@/lib/format";
import type { SerializedAppointment, Slot } from "@/lib/types";

type Mode = "view" | "complete" | "reschedule" | "cancel";

export function AppointmentDetail({ appt: a, onClose, onChanged }: { appt: SerializedAppointment; onClose: () => void; onChanged: () => void }) {
  const [mode, setMode] = useState<Mode>("view");
  const [busy, setBusy] = useState(false);
  const isFullBlock = a.type === "MANUAL_BLOCK" && !a.lubricatorId;
  const name = a.customer?.name ?? a.walkInName ?? (isFullBlock ? "Bloqueio de horário" : "Atendimento presencial");
  const phone = a.customer?.phone ?? a.walkInPhone;

  async function patch(body: object, success: string) {
    setBusy(true);
    try {
      await api(`/api/admin/appointments/${a.id}`, { method: "PATCH", json: body });
      toast.success(success);
      onChanged();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={isFullBlock ? "Bloqueio de horário" : "Atendimento"} size="lg">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="display text-3xl text-ink-950">{fmtTime(a.startsAt)}</p>
          <p className="text-sm text-gray-500">{fmtDateLong(a.startsAt)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={a.type === "ONLINE" ? "brand" : "dark"}>{a.type === "ONLINE" ? "Online" : "Presencial / bloqueio"}</Badge>
          <Badge tone={a.status === "COMPLETED" ? "green" : a.status === "CANCELED" ? "red" : "gray"}>{STATUS_LABEL[a.status]}</Badge>
        </div>
      </div>

      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <Info label="Cliente">
          <p className="font-semibold">{name}</p>
          {a.customer?.email && <p className="text-sm text-gray-500">{a.customer.email}</p>}
          {phone && (
            <a href={whatsappLink(phone)!} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
              <MessageCircle className="size-4" /> {fmtPhone(phone)}
            </a>
          )}
        </Info>
        <Info label="Lubrificador">
          {a.lubricator ? (
            <span className="flex items-center gap-2 font-semibold"><Avatar src={a.lubricator.photoUrl} name={a.lubricator.name} size={32} /> {a.lubricator.name}</span>
          ) : <span className="text-gray-500">Todos (horário inteiro)</span>}
        </Info>
        {a.vehicle?.brand && (
          <Info label="Veículo">
            <p className="font-semibold">{a.vehicle.type ? VEHICLE_LABEL[a.vehicle.type] : ""} · {a.vehicle.brand} {a.vehicle.model}</p>
            <p className="text-sm text-gray-500">Ano {a.vehicle.year ?? "—"} · Motor {a.vehicle.engine ?? "—"}</p>
          </Info>
        )}
        {a.services.length > 0 && (
          <Info label="Serviços">
            <ul className="text-sm">{a.services.map((s) => <li key={s.code}>• {s.name}</li>)}</ul>
          </Info>
        )}
        <Info label="Preferências">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={a.prefersPetronas ? "brand" : "gray"}><Droplets className="size-3" /> Óleo Petronas: {a.prefersPetronas ? "Sim" : "Não"}</Badge>
            <Badge tone={a.wantsQuote ? "amber" : "gray"}><FileText className="size-3" /> Orçamento prévio: {a.wantsQuote ? "Sim" : "Não"}</Badge>
          </div>
        </Info>
        {a.notes && <Info label="Observações"><p className="text-sm">{a.notes}</p></Info>}
        {a.status === "COMPLETED" && (
          <Info label="Execução">
            <p className="flex items-center gap-1.5 font-semibold"><Gauge className="size-4 text-brand-600" /> {a.recordedKm?.toLocaleString("pt-BR")} km</p>
            <p className="text-sm text-gray-500">Concluído em {a.completedAt && fmtDateTime(a.completedAt)}</p>
          </Info>
        )}
      </dl>

      {a.status === "SCHEDULED" && (
        <div className="mt-6 border-t border-gray-100 pt-5">
          {mode === "view" && (
            <div className="grid gap-2 sm:grid-cols-3">
              {!isFullBlock && <Button onClick={() => setMode("complete")}><CheckCircle2 className="size-4" /> Concluir</Button>}
              <Button variant="secondary" onClick={() => setMode("reschedule")}><CalendarClock className="size-4" /> Remarcar</Button>
              <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setMode("cancel")}>
                <XCircle className="size-4" /> {a.type === "MANUAL_BLOCK" ? "Liberar horário" : "Cancelar"}
              </Button>
            </div>
          )}
          {mode === "complete" && <CompleteForm busy={busy} onCancel={() => setMode("view")} onSubmit={(b) => patch({ action: "complete", ...b }, "Atendimento concluído!")} />}
          {mode === "reschedule" && (
            <RescheduleForm appt={a} fullBlock={isFullBlock} busy={busy} onCancel={() => setMode("view")}
              onSubmit={(b) => patch({ action: "reschedule", ...b }, "Agendamento remarcado.")} />
          )}
          {mode === "cancel" && (
            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-sm text-red-800">{a.type === "MANUAL_BLOCK" ? "Liberar este horário para novos agendamentos?" : "Cancelar este agendamento? O horário volta a ficar disponível no site."}</p>
              <div className="mt-3 flex gap-2">
                <Button variant="danger" loading={busy} onClick={() => patch({ action: "cancel" }, a.type === "MANUAL_BLOCK" ? "Horário liberado." : "Agendamento cancelado.")}>Confirmar</Button>
                <Button variant="secondary" onClick={() => setMode("view")}>Voltar</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function nowLocalInput() {
  const d = new Date();
  return `${localDateOf(d)}T${fmtTime(d)}`;
}

function CompleteForm({ busy, onSubmit, onCancel }: { busy: boolean; onSubmit: (b: { recordedKm: number; completedAt: string }) => void; onCancel: () => void }) {
  const [km, setKm] = useState("");
  const [at, setAt] = useState(nowLocalInput);
  const valid = /^\d+$/.test(km);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) onSubmit({ recordedKm: Number(km), completedAt: at }); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Quilometragem atual (KM)">
          <Input inputMode="numeric" autoFocus required value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))} placeholder="Ex.: 45230" />
        </Field>
        <Field label="Data/hora de execução">
          <Input type="datetime-local" required value={at} max={nowLocalInput()} onChange={(e) => setAt(e.target.value)} />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={busy} disabled={!valid}><CheckCircle2 className="size-4" /> Marcar como concluído</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Voltar</Button>
      </div>
    </form>
  );
}

function RescheduleForm({ appt, fullBlock, busy, onSubmit, onCancel }: {
  appt: SerializedAppointment; fullBlock: boolean; busy: boolean; onCancel: () => void;
  onSubmit: (b: { startsAt: string; lubricatorId: string | null }) => void;
}) {
  const [date, setDate] = useState(localDateOf(appt.startsAt));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [startsAt, setStartsAt] = useState("");
  const [lub, setLub] = useState<string>("");

  useEffect(() => {
    setSlots(null);
    setStartsAt("");
    api<{ slots: Slot[]; appointments: SerializedAppointment[] }>(`/api/admin/agenda?date=${date}`)
      .then((r) => {
        // Libera na listagem o horário atual do próprio agendamento
        setSlots(r.slots.map((s) => {
          if (s.startsAt !== appt.startsAt || !appt.lubricator) return s;
          const has = s.freeLubricators.some((l) => l.id === appt.lubricator!.id);
          return has ? s : { ...s, available: true, reason: undefined, freeLubricators: [...s.freeLubricators, appt.lubricator!] };
        }));
      })
      .catch((e) => toast.error(e.message));
  }, [date, appt]);

  const options = (slots ?? []).filter((s) => (fullBlock ? s.reason !== "PAST" && s.reason !== "BLOCKED" : s.available));
  const chosen = options.find((s) => s.startsAt === startsAt);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Data"><Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Field label="Horário">
          {!slots ? <div className="flex h-11 items-center"><Spinner /></div> : (
            <Select value={startsAt} onChange={(e) => { setStartsAt(e.target.value); setLub(""); }}>
              <option value="">{options.length ? "Selecione" : "Sem horários livres"}</option>
              {options.map((s) => <option key={s.startsAt} value={s.startsAt}>{s.time}{fullBlock ? "" : ` (${s.freeLubricators.length} livre)`}</option>)}
            </Select>
          )}
        </Field>
        {!fullBlock && (
          <Field label="Lubrificador">
            <Select value={lub} onChange={(e) => setLub(e.target.value)} disabled={!chosen}>
              <option value="">Automático</option>
              {chosen?.freeLubricators.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
      <div className="flex gap-2">
        <Button loading={busy} disabled={!startsAt} onClick={() => onSubmit({ startsAt, lubricatorId: lub || null })}
          className={cn(!startsAt && "opacity-50")}>Salvar novo horário</Button>
        <Button variant="secondary" onClick={onCancel}>Voltar</Button>
      </div>
    </div>
  );
}
