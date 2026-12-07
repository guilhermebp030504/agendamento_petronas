import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const barlow = Barlow_Condensed({ subsets: ["latin"], weight: ["700", "800"], style: ["italic"], variable: "--font-barlow", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Troca de Óleo Online | Petronas Centro Automotivo", template: "%s | Petronas Centro Automotivo" },
  description: "Agende sua troca de óleo online para carro ou moto, sem filas.",
};

export const viewport: Viewport = { themeColor: "#0F172A", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${barlow.variable}`}>
      <body style={{ fontFamily: "var(--font-inter), var(--font-sans)" }}>
        {children}
        <Toaster position="top-center" richColors closeButton toastOptions={{ style: { borderRadius: 14 } }} />
      </body>
    </html>
  );
}
