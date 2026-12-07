import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";

export const metadata = { title: "Painel — Login" };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const n = (await searchParams).next;
  const next = n && n.startsWith("/admin") ? n : "/admin/agenda";
  if (await getAdminSession()) redirect(next);
  return (
    <div className="racing-stripes flex min-h-dvh items-center justify-center bg-ink-950 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo dark subtitle="Painel do funcionário" /></div>
        <AdminLoginForm next={next} />
      </div>
    </div>
  );
}
