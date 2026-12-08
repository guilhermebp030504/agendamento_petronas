"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { Button, Card, cn, Field, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { maskPhone } from "@/lib/format";

type Mode = "login" | "register";

export function CustomerLoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [identifier, setIdentifier] = useState("");
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  function switchMode(m: Mode) {
    setMode(m);
    setErrors({});
  }

  function done() {
    router.replace(next);
    router.refresh();
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await api("/api/customer/session", { method: "POST", json: { identifier } });
      done();
    } catch (err) {
      const e = err as ApiError;
      if (e.code === "CUSTOMER_NOT_FOUND") {
        // Leva para o cadastro já com o dado informado preenchido.
        const isEmail = identifier.includes("@");
        setForm((f) => (isEmail ? { ...f, email: identifier.trim() } : { ...f, phone: maskPhone(identifier) }));
        setMode("register");
        setErrors({});
        toast.info(`${e.message} Complete seu cadastro para continuar.`);
      } else {
        setErrors({ identifier: e.message });
      }
      setLoading(false);
    }
  }

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await api("/api/customer/register", { method: "POST", json: form });
      done();
    } catch (err) {
      const e = err as ApiError & { issues?: { path: string[]; message: string }[] };
      if (e.code === "EMAIL_TAKEN") setErrors({ email: e.message });
      else if (e.code === "PHONE_TAKEN") setErrors({ phone: e.message });
      else toast.error(e.message);
      setLoading(false);
    }
  }

  return (
    <Card className="mt-6 overflow-hidden">
      <div className="grid grid-cols-2 border-b border-gray-100" role="tablist">
        {([["login", "Já tenho cadastro", LogIn], ["register", "Criar cadastro", UserPlus]] as const).map(([m, label, Icon]) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)}
            className={cn("flex items-center justify-center gap-2 border-b-2 py-3.5 text-sm font-semibold transition",
              mode === m ? "border-brand-500 text-ink-950" : "border-transparent text-gray-500 hover:text-ink-700")}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      <div className="p-5">
        {mode === "login" ? (
          <form onSubmit={login} className="space-y-4" noValidate>
            <Field label="E-mail ou telefone" error={errors.identifier} hint="Use o e-mail ou o WhatsApp informado no cadastro.">
              <Input autoFocus autoComplete="username" required value={identifier}
                onChange={(e) => setIdentifier(e.target.value)} placeholder="voce@email.com ou (11) 91234-5678" />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!identifier.trim()}>
              Entrar <ArrowRight className="size-4" />
            </Button>
            <p className="text-center text-sm text-gray-500">
              Primeira vez aqui?{" "}
              <button type="button" onClick={() => switchMode("register")} className="font-semibold text-brand-700 hover:underline">Criar cadastro</button>
            </p>
          </form>
        ) : (
          <form onSubmit={register} className="space-y-4" noValidate>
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
              Cadastrar e continuar <ArrowRight className="size-4" />
            </Button>
            <p className="text-center text-sm text-gray-500">
              Já tem cadastro?{" "}
              <button type="button" onClick={() => switchMode("login")} className="font-semibold text-brand-700 hover:underline">Entrar com e-mail ou telefone</button>
            </p>
          </form>
        )}
      </div>
    </Card>
  );
}
