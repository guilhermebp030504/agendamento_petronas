"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, CalendarDays, Clock, LogOut, Settings, Users, Wifi, WifiOff, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fmtDateTime, fmtTime, VEHICLE_LABEL } from "@/lib/format";
import type { SerializedAppointment } from "@/lib/types";
import { playAlert, unlockAudio } from "./sound";

/** Evento global para as telas do painel recarregarem dados. */
export const REFRESH_EVENT = "admin:refresh";
export const emitRefresh = () => window.dispatchEvent(new Event(REFRESH_EVENT));

const NAV = [
  { href: "/admin/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/admin/lubrificadores", label: "Lubrificadores", icon: Users },
  { href: "/admin/configuracoes", label: "Configurações", icon: Settings },
];

const SOON_MINUTES = 15;
const POLL_MS = 30_000;

function loadSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(key) ?? "[]"));
  } catch {
    return new Set();
  }
}
function saveSet(key: string, s: Set<string>) {
  try {
    sessionStorage.setItem(key, JSON.stringify([...s].slice(-300)));
  } catch {}
}

function who(a: SerializedAppointment) {
  return a.customer?.name ?? a.walkInName ?? "Cliente presencial";
}

export function AdminShell({ adminName, children }: { adminName: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [live, setLive] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [soon, setSoon] = useState<SerializedAppointment[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const seenNew = useRef<Set<string>>(new Set());
  const alertedSoon = useRef<Set<string>>(new Set());
  const lastCheck = useRef<string>(new Date().toISOString());

  useEffect(() => {
    seenNew.current = loadSet("pt_seen_new");
    alertedSoon.current = loadSet("pt_alerted_soon");
    setDismissed(loadSet("pt_dismissed_soon"));
    try {
      if (localStorage.getItem("pt_sound") === "1") {
        // Tenta reativar silenciosamente; se o navegador bloquear, o botão continua disponível.
        unlockAudio().then((ok) => setSoundOn(ok));
      }
    } catch {}
  }, []);

  const notifyNew = useCallback((a: Pick<SerializedAppointment, "id">, message: string) => {
    if (seenNew.current.has(a.id)) return;
    seenNew.current.add(a.id);
    saveSet("pt_seen_new", seenNew.current);
    playAlert("new");
    toast.success("Novo agendamento online", { description: message, duration: 15_000 });
  }, []);

  // Polling de segurança: novos agendamentos (se o SSE cair) + atendimentos próximos.
  const poll = useCallback(async () => {
    try {
      const r = await api<{ serverTime: string; recent: SerializedAppointment[]; upcoming: SerializedAppointment[] }>(
        `/api/admin/appointments?since=${encodeURIComponent(lastCheck.current)}&upcomingMinutes=${SOON_MINUTES}`,
      );
      lastCheck.current = r.serverTime;
      let changed = false;
      for (const a of r.recent) {
        if (!seenNew.current.has(a.id)) changed = true;
        notifyNew(a, `${who(a)} — ${a.vehicle ? `${VEHICLE_LABEL[a.vehicle.type]} ${a.vehicle.brand} ${a.vehicle.model}` : ""} às ${fmtDateTime(a.startsAt)}`);
      }
      if (changed) emitRefresh();
      setSoon(r.upcoming);
      for (const a of r.upcoming) {
        if (alertedSoon.current.has(a.id)) continue;
        alertedSoon.current.add(a.id);
        saveSet("pt_alerted_soon", alertedSoon.current);
        const mins = Math.max(1, Math.round((new Date(a.startsAt).getTime() - Date.now()) / 60_000));
        playAlert("soon");
        toast.warning(`Atendimento em ${mins} min`, {
          description: `${fmtTime(a.startsAt)} · ${who(a)}${a.lubricator ? ` · ${a.lubricator.name}` : ""}`,
          duration: 20_000,
        });
      }
    } catch (e) {
      if ((e as { status?: number }).status === 401) router.replace("/admin/login");
    }
  }, [notifyNew, router]);

  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  // Tempo real via SSE (reconecta automaticamente).
  useEffect(() => {
    const es = new EventSource("/api/admin/events");
    es.addEventListener("ready", () => setLive(true));
    es.onerror = () => setLive(false);
    es.onmessage = (msg) => {
      const e = JSON.parse(msg.data) as { type: string; appointmentId?: string; message?: string };
      if (e.type === "appointment.created" && e.appointmentId) {
        notifyNew({ id: e.appointmentId }, e.message ?? "");
      } else if (e.type === "appointment.canceled" || e.type === "appointment.updated") {
        playAlert("info");
        if (e.message) toast.info(e.type === "appointment.canceled" ? "Agendamento cancelado" : "Agendamento remarcado", { description: e.message, duration: 10_000 });
      }
      emitRefresh();
      if (e.type !== "appointment.completed") poll();
    };
    return () => es.close();
  }, [notifyNew, poll]);

  async function toggleSound() {
    if (soundOn) {
      setSoundOn(false);
      try { localStorage.setItem("pt_sound", "0"); } catch {}
      return;
    }
    const ok = await unlockAudio();
    setSoundOn(ok);
    try { localStorage.setItem("pt_sound", ok ? "1" : "0"); } catch {}
    if (ok) playAlert("info");
    else toast.error("Seu navegador não permitiu áudio.");
  }

  async function logout() {
    await api("/api/admin/session", { method: "DELETE" });
    router.replace("/admin/login");
    router.refresh();
  }

  const visibleSoon = soon.filter((a) => !dismissed.has(a.id));

  return (
    <div className="min-h-dvh bg-gray-100 lg:pl-60">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-ink-950 text-white lg:flex">
        <div className="px-5 py-6"><Logo dark subtitle="Painel" /></div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
              pathname.startsWith(href) ? "bg-brand-500 text-white" : "text-gray-300 hover:bg-white/10")}>
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4 text-sm">
          <p className="truncate font-semibold">{adminName}</p>
          <button onClick={logout} className="mt-2 flex items-center gap-2 text-gray-400 hover:text-white"><LogOut className="size-4" /> Sair</button>
        </div>
      </aside>

      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <div className="lg:hidden"><Logo subtitle="Painel" /></div>
          <div className="ml-auto flex items-center gap-2">
            <span title={live ? "Conectado em tempo real" : "Reconectando… (atualização a cada 30s)"}
              className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", live ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
              {live ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
              <span className="hidden sm:inline">{live ? "Ao vivo" : "Reconectando"}</span>
            </span>
            <button onClick={toggleSound}
              className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition",
                soundOn ? "bg-brand-500 text-white" : "animate-pulse bg-amber-400 text-ink-950")}>
              {soundOn ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
              {soundOn ? "Som ativo" : "Ativar som"}
            </button>
            <button onClick={logout} className="rounded-full p-2 text-gray-500 hover:bg-gray-100 lg:hidden" aria-label="Sair"><LogOut className="size-4" /></button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-gray-100 px-2 py-1.5 lg:hidden">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold",
              pathname.startsWith(href) ? "bg-ink-950 text-white" : "text-gray-600")}>
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
      </header>

      {/* Banner: atendimentos começando em breve */}
      {visibleSoon.length > 0 && (
        <div className="space-y-2 px-4 pt-4">
          {visibleSoon.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-amber-400 px-4 py-3 text-ink-950 shadow-lg shadow-amber-400/30">
              <Clock className="size-5 shrink-0 animate-pulse" />
              <p className="flex-1 text-sm font-semibold">
                Começa às {fmtTime(a.startsAt)}: {who(a)}
                {a.vehicle && ` · ${a.vehicle.brand} ${a.vehicle.model}`}
                {a.lubricator && ` · ${a.lubricator.name}`}
              </p>
              <button aria-label="Dispensar" className="rounded-full p-1 hover:bg-black/10"
                onClick={() => setDismissed((d) => { const n = new Set(d).add(a.id); saveSet("pt_dismissed_soon", n); return n; })}>
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <main className="p-4 lg:p-6">{children}</main>
    </div>
  );
}
