"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CalendarCheck2, Check, CheckCircle2, Droplets, FileText } from "lucide-react";
import { Avatar, Button, Card, cn, Field, Spinner, Toggle } from "@/components/ui";
import { DateSlotPicker } from "./DateSlotPicker";
import { LubricatorPicker } from "./LubricatorPicker";
import { validateVehicle, VehicleForm } from "./VehicleForm";
import { api, ApiError } from "@/lib/api-client";
import { fmtDateLong, fmtTime, VEHICLE_LABEL } from "@/lib/format";
import type { SerializedAppointment, ServiceItem, Slot, VehicleData } from "@/lib/types";

const STEPS = ["Horário", "Profissional", "Veículo", "Serviços", "Confirmar"] as const;

export function BookingWizard() {
  const [step, setStep] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [lubricatorId, setLubricatorId] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<VehicleData>({ type: "CAR", brand: "", model: "", year: "", engine: "" });
  const [vehicleErrors, setVehicleErrors] = useState<Record<string, string>>({});
  const [services, setServices] = useState<ServiceItem[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [prefersPetronas, setPrefersPetronas] = useState<boolean | null>(null);
  const [wantsQuote, setWantsQuote] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [done, setDone] = useState<SerializedAppointment | null>(null);

  useEffect(() => {
    api<{ services: ServiceItem[] }>("/api/services").then((r) => {
      setServices(r.services);
      setSelected(new Set(r.services.filter((s) => s.isDefault).map((s) => s.code)));
    });
    // Pré-preenche o veículo com o último agendamento do cliente
    api<{ appointments: SerializedAppointment[] }>("/api/appointments")
      .then(({ appointments }) => {
        const v = appointments.find((a) => a.vehicle)?.vehicle;
        if (v?.type) setVehicle({ type: v.type, brand: v.brand ?? "", model: v.model ?? "", year: String(v.year ?? ""), engine: v.engine ?? "" });
      })
      .catch(() => {});
  }, []);

  const lubricator = slot?.freeLubricators.find((l) => l.id === lubricatorId) ?? null;

  function next() {
    if (step === 0 && !slot) return toast.error("Escolha um horário disponível.");
    if (step === 2) {
      const errs = validateVehicle(vehicle);
      setVehicleErrors(errs);
      if (Object.keys(errs).length) return toast.error("Confira os dados do veículo.");
    }
    if (step === 3 && prefersPetronas === null) return toast.error("Responda se tem preferência por óleo Petronas.");
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirm() {
    if (!slot) return;
    setSubmitting(true);
    try {
      const r = await api<{ appointment: SerializedAppointment }>("/api/appointments", {
        method: "POST",
        json: {
          startsAt: slot.startsAt,
          lubricatorId,
          vehicle: { ...vehicle, year: Number(vehicle.year) },
          prefersPetronas: !!prefersPetronas,
          wantsQuote,
          services: [...selected],
          notes: notes || undefined,
        },
      });
      setDone(r.appointment);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const err = e as ApiError;
      toast.error(err.message);
      if (err.status === 409 || err.status === 422) {
        setSlot(null);
        setLubricatorId(null);
        setReloadKey((k) => k + 1);
        setStep(0);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done) return <Success appt={done} />;

  return (
    <div className="mx-auto max-w-2xl px-4 pb-32 pt-6">
      <Progress step={step} onJump={(i) => i < step && setStep(i)} />

      <h1 className="display mt-6 text-3xl text-ink-950 sm:text-4xl">
        {["Escolha o horário", "Escolha o profissional", "Seu veículo", "Serviços e preferências", "Revise e confirme"][step]}
      </h1>

      <div className="mt-5">
        {step === 0 && (
          <DateSlotPicker
            date={date}
            slot={slot}
            reloadKey={reloadKey}
            onChange={(d, s) => {
              setDate(d);
              setSlot(s);
              if (s && lubricatorId && !s.freeLubricators.some((l) => l.id === lubricatorId)) setLubricatorId(null);
            }}
          />
        )}
        {step === 1 && slot && <LubricatorPicker slot={slot} value={lubricatorId} onChange={setLubricatorId} />}
        {step === 2 && <VehicleForm value={vehicle} onChange={setVehicle} errors={vehicleErrors} />}
        {step === 3 && (
          <div className="space-y-6">
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Serviços</h3>
              {!services ? <Spinner /> : (
                <div className="space-y-2">
                  {services.map((s) => {
                    const on = selected.has(s.code);
                    return (
                      <button key={s.code} type="button" disabled={s.isDefault}
                        onClick={() => setSelected((prev) => { const n = new Set(prev); if (n.has(s.code)) n.delete(s.code); else n.add(s.code); return n; })}
                        className={cn("flex w-full items-center gap-3 rounded-xl border-2 p-3.5 text-left transition",
                          on ? "border-brand-500 bg-brand-50" : "border-gray-200 bg-white hover:border-brand-300", s.isDefault && "cursor-default")}>
                        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md border-2", on ? "border-brand-500 bg-brand-500 text-white" : "border-gray-300")}>
                          {on && <Check className="size-4" />}
                        </span>
                        <span className="font-semibold">{s.name}</span>
                        {s.isDefault && <span className="ml-auto text-xs font-semibold text-brand-700">Incluso</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Tem preferência por óleo Petronas?</h3>
              <div className="grid grid-cols-2 gap-3">
                {([true, false] as const).map((v) => (
                  <button key={String(v)} type="button" onClick={() => setPrefersPetronas(v)}
                    className={cn("flex h-14 items-center justify-center gap-2 rounded-xl border-2 font-bold transition",
                      prefersPetronas === v ? "border-brand-500 bg-ink-950 text-white" : "border-gray-200 bg-white hover:border-brand-300")}>
                    {v && <Droplets className={cn("size-5", prefersPetronas === v ? "text-brand-400" : "text-brand-500")} />}
                    {v ? "Sim" : "Não"}
                  </button>
                ))}
              </div>
            </section>

            <Toggle checked={wantsQuote} onChange={setWantsQuote}
              label={<span className="flex items-center gap-2"><FileText className="size-4 text-brand-600" /> Desejo solicitar um orçamento prévio</span>}
              description="Nossa equipe envia os valores antes de executar o serviço." />

            <Field label="Observações (opcional)">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3}
                className="w-full rounded-xl border border-gray-300 p-3 text-[15px] focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
                placeholder="Ex.: barulho no motor, óleo específico…" />
            </Field>
          </div>
        )}
        {step === 4 && slot && (
          <Card className="divide-y divide-gray-100">
            <Row label="Data e horário">
              <span >{fmtDateLong(slot.startsAt)}</span> às <b>{fmtTime(slot.startsAt)}</b>
            </Row>
            <Row label="Profissional">
              {lubricator ? (
                <span className="flex items-center gap-2"><Avatar src={lubricator.photoUrl} name={lubricator.name} size={28} /> {lubricator.name}</span>
              ) : "Qualquer profissional disponível"}
            </Row>
            <Row label="Veículo">
              {VEHICLE_LABEL[vehicle.type]} · {vehicle.brand} {vehicle.model} · {vehicle.year} · Motor {vehicle.engine}
            </Row>
            <Row label="Serviços">{services?.filter((s) => selected.has(s.code)).map((s) => s.name).join(", ")}</Row>
            <Row label="Óleo Petronas">{prefersPetronas ? "Sim, tenho preferência" : "Sem preferência"}</Row>
            <Row label="Orçamento prévio">{wantsQuote ? "Sim" : "Não"}</Row>
            {notes && <Row label="Observações">{notes}</Row>}
          </Card>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          {step > 0 && (
            <Button variant="secondary" size="lg" onClick={() => setStep((s) => s - 1)} aria-label="Voltar">
              <ArrowLeft className="size-4" />
            </Button>
          )}
          <div className="min-w-0 flex-1 text-sm">
            {slot ? (
              <>
                <span className="block truncate font-bold">{fmtDateLong(slot.startsAt)}</span>
                <span className="text-gray-500">às {fmtTime(slot.startsAt)}{lubricator ? ` · ${lubricator.name}` : ""}</span>
              </>
            ) : <span className="text-gray-500">Nenhum horário selecionado</span>}
          </div>
          {step < STEPS.length - 1 ? (
            <Button size="lg" onClick={next} disabled={step === 0 && !slot}>
              Continuar <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button size="lg" onClick={confirm} loading={submitting}>
              <CalendarCheck2 className="size-4" /> Confirmar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Progress({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <ol className="flex gap-1.5">
      {STEPS.map((label, i) => (
        <li key={label} className="flex-1">
          <button type="button" onClick={() => onJump(i)} className="w-full text-left" disabled={i >= step}>
            <span className={cn("block h-1.5 rounded-full transition", i <= step ? "bg-brand-500" : "bg-gray-300")} />
            <span className={cn("mt-1.5 hidden text-xs font-semibold sm:block", i === step ? "text-brand-700" : "text-gray-400")}>{label}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 p-4 sm:flex-row sm:gap-4">
      <span className="w-40 shrink-0 text-sm font-medium text-gray-500">{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}

function Success({ appt }: { appt: SerializedAppointment }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12 text-center">
      <div className="mx-auto flex size-20 animate-pulse-ring items-center justify-center rounded-full bg-brand-500 text-white">
        <CheckCircle2 className="size-10" />
      </div>
      <h1 className="display mt-6 text-4xl text-ink-950">Agendado!</h1>
      <p className="mt-2 text-gray-600">Te esperamos no horário marcado.</p>
      <Card className="mt-6 p-5 text-left">
        <p className="text-sm text-gray-500">Data e horário</p>
        <p className="text-lg font-bold">{fmtDateLong(appt.startsAt)} às {fmtTime(appt.startsAt)}</p>
        {appt.lubricator && (
          <div className="mt-4 flex items-center gap-3">
            <Avatar src={appt.lubricator.photoUrl} name={appt.lubricator.name} size={44} />
            <div>
              <p className="text-sm text-gray-500">Profissional</p>
              <p className="font-semibold">{appt.lubricator.name}</p>
            </div>
          </div>
        )}
        {appt.vehicle && (
          <p className="mt-4 text-sm text-gray-600">{VEHICLE_LABEL[appt.vehicle.type]} {appt.vehicle.brand} {appt.vehicle.model} ({appt.vehicle.year})</p>
        )}
      </Card>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link href="/meus-agendamentos" className="inline-flex h-12 items-center justify-center rounded-xl bg-ink-950 px-6 font-semibold text-white hover:bg-ink-800">Meus agendamentos</Link>
        <Link href="/" className="inline-flex h-12 items-center justify-center rounded-xl px-6 font-semibold text-ink-700 ring-1 ring-gray-300 hover:bg-gray-50">Voltar ao início</Link>
      </div>
    </div>
  );
}
