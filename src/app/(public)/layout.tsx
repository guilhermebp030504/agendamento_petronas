import Link from "next/link";
import { Logo } from "@/components/Logo";
import { CustomerMenu } from "@/components/booking/CustomerMenu";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/" aria-label="Início"><Logo dark /></Link>
          <CustomerMenu />
        </div>
        <div className="h-1 bg-gradient-to-r from-brand-500 via-brand-300 to-brand-500" />
      </header>
      <main className="flex-1">{children}</main>
      <footer className="bg-ink-950 py-8 text-center text-sm text-gray-400">
        <p>Seg a Sex 06h–22h · Sábado em horário especial · Domingo fechado</p>
        <p className="mt-1 text-xs text-gray-500">Cancelamento e remarcação gratuitos, sem penalidades.</p>
      </footer>
    </div>
  );
}
