import type { ReactNode } from "react";
import { Hind_Siliguri } from "next/font/google";
import { AdminGate } from "@/components/admin/admin-gate";
import { AdminProviders } from "@/components/admin/admin-providers";
import { Toaster } from "@/components/ui/sonner";

// One family for the whole console: designed for Bangla UI text and ships Latin
// glyphs, so mixed Bangla words and English numbers sit on the same baseline.
const adminFont = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-admin",
});

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="bn" className={`${adminFont.variable} admin-console min-h-dvh bg-paper text-navy`}>
      <AdminProviders>
        <AdminGate>{children}</AdminGate>
        <Toaster richColors position="top-right" />
      </AdminProviders>
    </div>
  );
}
