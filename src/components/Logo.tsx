import clsx from "clsx";

/** Marca do centro automotivo: gota de óleo estilizada + nome. */
export function Logo({ dark = false, className, subtitle = "Centro Automotivo" }: { dark?: boolean; className?: string; subtitle?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#00A19C" />
        <path d="M16 6c3.4 4.6 6.5 8.4 6.5 12a6.5 6.5 0 0 1-13 0C9.5 14.4 12.6 10.6 16 6Z" fill="#fff" />
        <path d="M13.2 18.6a2.8 2.8 0 0 0 2.8 2.8" stroke="#00A19C" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
      <span className="leading-none">
        <span className={clsx("display block text-xl", dark ? "text-white" : "text-ink-950")}>Petronas</span>
        <span className={clsx("block whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.2em]", dark ? "text-brand-300" : "text-brand-700")}>{subtitle}</span>
      </span>
    </span>
  );
}
