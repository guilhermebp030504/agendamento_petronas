"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarCheck, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type Customer = { id: string; name: string } | null;

export function CustomerMenu() {
  const [customer, setCustomer] = useState<Customer | undefined>(undefined);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    api<{ customer: Customer }>("/api/customer/session").then((r) => setCustomer(r.customer)).catch(() => setCustomer(null));
  }, [pathname]);

  if (customer === undefined) return <span className="h-9 w-24" />;
  if (!customer)
    return (
      <Link href="/entrar?next=/meus-agendamentos" className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
        <span className="sm:hidden">Entrar</span>
        <span className="hidden sm:inline">Meus agendamentos</span>
      </Link>
    );
  return (
    <div className="flex items-center gap-1">
      <Link href="/meus-agendamentos" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
        <CalendarCheck className="size-4 text-brand-300" />
        <span className="hidden sm:inline">Olá, {customer.name.split(" ")[0]}</span>
        <span className="sm:hidden">Meus</span>
      </Link>
      <button
        title="Sair"
        aria-label="Sair"
        className="rounded-xl p-2 text-gray-400 hover:bg-white/10 hover:text-white"
        onClick={async () => {
          await api("/api/customer/session", { method: "DELETE" });
          setCustomer(null);
          router.push("/");
          router.refresh();
        }}
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
