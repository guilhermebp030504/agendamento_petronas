import Link from "next/link";
import { CalendarClock, Bike, Car, Droplets, ShieldCheck, Timer, Wrench } from "lucide-react";

export default function HomePage() {
  return (
    <>
      <section className="racing-stripes relative overflow-hidden bg-ink-950 text-white">
        <div className="absolute -right-32 -top-32 size-96 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-4 pb-16 pt-12 sm:pb-24 sm:pt-20">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-brand-300 ring-1 ring-brand-500/40">
            <Droplets className="size-3.5" /> Carros e motos
          </span>
          <h1 className="display mt-5 text-5xl leading-[0.95] sm:text-7xl">
            Troca de óleo <br />
            <span className="text-brand-400">sem fila.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-gray-300">
            Escolha o dia, o horário e o profissional. Chegue no horário marcado e seja atendido por quem entende de motor.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/agendar" className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-7 text-base font-bold text-white shadow-lg shadow-brand-500/30 transition hover:bg-brand-600 active:scale-[0.98]">
              <CalendarClock className="size-5" /> Agendar agora
            </Link>
            <Link href="/meus-agendamentos" className="inline-flex h-14 items-center justify-center rounded-2xl px-7 text-base font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10">
              Meus agendamentos
            </Link>
          </div>
        </div>
      </section>

      <section className="relative z-10 mx-auto -mt-8 grid max-w-5xl gap-3 px-4 sm:grid-cols-3">
        {[
          { icon: Timer, title: "Atendimento em 1h", text: "Horários de hora em hora, das 06h às 22h em dias úteis." },
          { icon: Wrench, title: "Serviço completo", text: "Óleo, filtros de óleo, combustível, ar e ar-condicionado." },
          { icon: ShieldCheck, title: "Sem burocracia", text: "Cancele ou remarque quando quiser, sem taxas." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-200">
            <Icon className="size-6 text-brand-500" />
            <h3 className="mt-3 font-bold">{title}</h3>
            <p className="mt-1 text-sm text-gray-600">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="display text-3xl text-ink-950">Como funciona</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-4">
          {["Identifique-se com nome, e-mail e WhatsApp", "Escolha data, horário e profissional", "Informe o veículo e os serviços", "Pronto! É só chegar no horário"].map((t, i) => (
            <li key={t} className="flex gap-3 sm:flex-col">
              <span className="display flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-xl text-brand-400">{i + 1}</span>
              <span className="text-sm font-medium text-ink-700">{t}</span>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex items-center gap-4 rounded-2xl bg-brand-500 p-6 text-white">
          <div className="flex gap-2"><Car className="size-8" /><Bike className="size-8" /></div>
          <p className="font-semibold">Agendamentos online com no mínimo 4 horas de antecedência. Para hoje, consulte disponibilidade presencial.</p>
        </div>
      </section>
    </>
  );
}
