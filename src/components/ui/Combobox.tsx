"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { cn } from "./index";

export type ComboItem = { code: string; name: string };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Select pesquisável, leve e acessível o suficiente para listas da FIPE (centenas de itens). */
export function Combobox({
  items, value, onChange, placeholder, disabled, loading, emptyText = "Nenhum resultado",
}: {
  items: ComboItem[];
  value: ComboItem | null;
  onChange: (item: ComboItem | null) => void;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    const list = q ? items.filter((i) => norm(i.name).includes(q)) : items;
    return list.slice(0, 80);
  }, [items, query]);

  function select(item: ComboItem) {
    onChange(item);
    setQuery("");
    setOpen(false);
  }

  return (
    <div ref={wrap} className="relative">
      <div className="relative">
        <input
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          value={open ? query : (value?.name ?? "")}
          placeholder={value?.name ?? placeholder}
          onFocus={() => { setOpen(true); setActive(0); }}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter" && open && filtered[active]) { e.preventDefault(); select(filtered[active]); }
            else if (e.key === "Escape") setOpen(false);
          }}
          className="h-11 w-full rounded-xl border border-gray-300 bg-white pl-3 pr-9 text-[15px] placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-gray-100"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <ChevronDown className="size-4" />}
        </span>
      </div>
      {open && !disabled && !loading && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-xl">
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-gray-500">{emptyText}</li>
          ) : (
            filtered.map((i, idx) => (
              <li
                key={i.code}
                role="option"
                aria-selected={value?.code === i.code}
                onMouseDown={(e) => { e.preventDefault(); select(i); }}
                onMouseEnter={() => setActive(idx)}
                className={cn("cursor-pointer px-3 py-2 text-sm", idx === active && "bg-brand-50", value?.code === i.code && "font-semibold text-brand-800")}
              >
                {i.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
