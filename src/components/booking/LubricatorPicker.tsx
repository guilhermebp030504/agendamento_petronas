"use client";
import { Check, Users } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import type { Slot } from "@/lib/types";

export function LubricatorPicker({ slot, value, onChange }: { slot: Slot; value: string | null; onChange: (id: string | null) => void }) {
  const Option = ({ id, children }: { id: string | null; children: React.ReactNode }) => {
    const selected = value === id;
    return (
      <button
        type="button"
        onClick={() => onChange(id)}
        className={cn(
          "relative flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition",
          selected ? "border-brand-500 bg-brand-50" : "border-gray-200 bg-white hover:border-brand-300",
        )}
      >
        {children}
        <span className={cn("ml-auto flex size-6 shrink-0 items-center justify-center rounded-full border-2", selected ? "border-brand-500 bg-brand-500 text-white" : "border-gray-300")}>
          {selected && <Check className="size-4" />}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <Option id={null}>
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink-950 text-brand-400">
          <Users className="size-6" />
        </span>
        <span>
          <span className="block font-bold">Qualquer profissional disponível</span>
          <span className="text-sm text-gray-500">Atribuímos o primeiro lubrificador livre</span>
        </span>
      </Option>
      {slot.freeLubricators.map((l) => (
        <Option key={l.id} id={l.id}>
          <Avatar src={l.photoUrl} name={l.name} size={56} />
          <span>
            <span className="block font-bold">{l.name}</span>
            <span className="text-sm text-gray-500">Lubrificador · disponível às {slot.time}</span>
          </span>
        </Option>
      ))}
    </div>
  );
}
