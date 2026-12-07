"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { Button, Card, Field, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { maskPhone } from "@/lib/format";

export function CustomerLoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await api("/api/customer/session", { method: "POST", json: form });
      router.replace(next);
      router.refresh();
    } catch (err) {
      const e = err as ApiError & { issues?: unknown };
      if (e.code === "PHONE_MISMATCH") setErrors({ phone: e.message });
      else toast.error(e.message);
      setLoading(false);
    }
  }

  return (
    <Card className="mt-6 p-5">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Nome completo" error={errors.name}>
          <Input autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Maria Oliveira" />
        </Field>
        <Field label="E-mail" error={errors.email}>
          <Input type="email" inputMode="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="voce@email.com" />
        </Field>
        <Field label="Telefone / WhatsApp" error={errors.phone} hint="Com DDD. Usaremos para confirmar seu horário.">
          <Input type="tel" inputMode="tel" autoComplete="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} placeholder="(11) 91234-5678" />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Continuar <ArrowRight className="size-4" />
        </Button>
        <p className="text-center text-xs text-gray-500">Já agendou antes? Use o mesmo e-mail e telefone para ver seus horários.</p>
      </form>
    </Card>
  );
}
