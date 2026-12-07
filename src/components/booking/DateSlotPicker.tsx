"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarX2, RefreshCw } from "lucide-react";
import { cn, EmptyState, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { cap, fmtDateStr, REASON_LABEL } from "@/lib/format";
import type { CalendarDay, Slot } from "@/lib/types";

type Props = {
  excludeId?: string;
  date: string | null;
  slot: Slot | null;
  onChange: (date: string, slot: Slot | null) => void;
  /** Incrementar força recarregar (ex.: após conflito 409) */
  reloadKey?: number;
};

export function DateSlotPicker({ excludeId, date, slot, onChange, reloadKey = 0 }: Props) {
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qs = excludeId ? `&exclude=${excludeId}` : "";
  const stripRef = useRef<HTMLDivElement>(null);

  const loadDays = useCallback(async () => {
    try {
      const r = await api<{ days: CalendarDay[] }>(`/api/availability/calendar?days=30${qs}`);
      setDays(r.days);
      return r.days;
    } catch (e) {
      setError((e as Error).message);
      return [];
    }
  }, [qs]);

  const loadSlots = useCallback(
    async (d: string) => {
      setLoadingSlots(true);
      try {
        const r = await api<{ slots: Slot[] }>(`/api/availability?date=${d}${qs}`);
        setSlots(r.slots);
        return r.slots;
      } catch (e) {
        setError((e as Error).message);
        return [];
      } finally {
        setLoadingSlots(false);
      }
    },
    [qs],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const ds = await loadDays();
      if (!alive) return;
      const target = date ?? ds.find((d) => d.availableSlots > 0)?.date;
      if (target) {
        const ss = await loadSlots(target);
        if (!alive) return;
        // Mantém o slot selecionado só se ainda estiver disponível
        const still = slot ? ss.find((s) => s.startsAt === slot.startsAt && s.available) ?? null : null;
        onChange(target, still);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, loadDays, loadSlots]);

  useEffect(() => {
    if (!date || !stripRef.current) return;
    stripRef.current.querySelector<HTMLElement>(`[data-date="${date}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [date, days]);

  async function pickDay(d: string) {
    onChange(d, null);
    await loadSlots(d);
  }

  if (error) return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!days) return <div className="flex justify-center py-10"><Spinner /></div>;

  const available = slots?.filter((s) => s.available) ?? [];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Data</h3>
        <button type="button" onClick={() => date && pickDay(date).then(loadDays)} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          <RefreshCw className="size-3.5" /> Atualizar
        </button>
      </div>
      <div ref={stripRef} className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
        {days.map((d) => {
          const disabled = !d.isOpen || d.availableSlots === 0;
          const selected = d.date === date;
          return (
            <button
              key={d.date}
              data-date={d.date}
              type="button"
              disabled={disabled}
              onClick={() => pickDay(d.date)}
              className={cn(
                "flex w-[72px] shrink-0 snap-start flex-col items-center rounded-2xl border-2 py-2.5 transition",
                selected ? "border-brand-500 bg-brand-500 text-white shadow-lg shadow-brand-500/30" : "border-gray-200 bg-white hover:border-brand-300",
                disabled && "cursor-not-allowed border-dashed bg-gray-50 opacity-50 hover:border-gray-200",
              )}
              title={d.reason ?? undefined}
            >
              <span className="text-[11px] font-semibold uppercase">{fmtDateStr(d.date, { weekday: "short" }).replace(".", "")}</span>
              <span className="display text-2xl leading-tight">{d.date.slice(8)}</span>
              <span className="text-[10px] uppercase">{fmtDateStr(d.date, { month: "short" }).replace(".", "")}</span>
              <span className={cn("mt-1 text-[10px] font-semibold", selected ? "text-brand-50" : "text-gray-500")}>
                {!d.isOpen ? "Fechado" : d.availableSlots === 0 ? "Lotado" : `${d.availableSlots} hor.`}
              </span>
            </button>
          );
        })}
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Horário {date && <span className="normal-case text-ink-700">— {cap(fmtDateStr(date, { weekday: "long", day: "2-digit", month: "long" }))}</span>}
      </h3>
      {loadingSlots || !slots ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : slots.length === 0 ? (
        <EmptyState icon={<CalendarX2 className="size-8" />} title="Loja fechada nesta data" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {slots.map((s) => {
              const selected = slot?.startsAt === s.startsAt;
              return (
                <button
                  key={s.startsAt}
                  type="button"
                  disabled={!s.available}
                  onClick={() => date && onChange(date, s)}
                  className={cn(
                    "relative flex h-16 flex-col items-center justify-center rounded-xl border-2 transition",
                    selected ? "border-brand-500 bg-ink-950 text-white" : "border-gray-200 bg-white hover:border-brand-400",
                    !s.available && "cursor-not-allowed border-transparent bg-gray-100 text-gray-400 hover:border-transparent",
                  )}
                >
                  <span className={cn("text-lg font-bold", !s.available && "line-through decoration-1")}>{s.time}</span>
                  <span className={cn("text-[10px] font-semibold", selected ? "text-brand-300" : s.available ? "text-brand-700" : "")}>
                    {s.available ? (s.remaining > 1 ? `${s.remaining} vagas` : "1 vaga") : REASON_LABEL[s.reason ?? "FULL"]}
                  </span>
                </button>
              );
            })}
          </div>
          {available.length === 0 && <p className="mt-3 text-sm text-gray-500">Nenhum horário livre nesta data. Escolha outro dia.</p>}
        </>
      )}
    </div>
  );
}
