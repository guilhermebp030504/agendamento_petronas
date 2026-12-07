import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth";
import { CustomerLoginForm } from "@/components/booking/CustomerLoginForm";

export const metadata = { title: "Identificação" };

function safeNext(n: string | undefined) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/agendar";
}

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCustomerSession()) redirect(next);
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="display text-4xl text-ink-950">Identifique-se</h1>
      <p className="mt-2 text-gray-600">Sem senha: usamos seus dados apenas para confirmar e gerenciar seus agendamentos.</p>
      <CustomerLoginForm next={next} />
    </div>
  );
}
