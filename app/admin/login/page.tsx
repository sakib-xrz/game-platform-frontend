"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, EyeOff, Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { BrandLockup } from "@/components/admin/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminErrorInfo } from "@/lib/admin-errors-bn";

export default function AdminLoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<{ title: string; next: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), password: data.get("password") }),
      });
      const body = (await response.json().catch(() => null)) as { code?: string; data?: { identity?: { force_password_change?: boolean } } } | null;
      if (!response.ok) {
        setError(adminErrorInfo(body?.code, response.status));
        return;
      }
      router.replace(body?.data?.identity?.force_password_change ? "/admin/password" : "/admin");
      router.refresh();
    } catch {
      setError(adminErrorInfo("NETWORK_ERROR", 0));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(440px,560px)]">
      <aside className="hidden flex-col bg-navy p-12 text-white lg:flex">
        <BrandLockup size="lg" />
        <div className="my-auto max-w-lg py-10">
          <h2 className="text-[32px] font-bold leading-tight">অ্যাডমিন কন্ট্রোল প্যানেল</h2>
          <p className="mt-3 text-white/70">গেম, প্লেয়ার, ব্যালান্স আর লাভ-লসের নিয়ম — এক জায়গা থেকে দেখুন ও নিয়ন্ত্রণ করুন।</p>
          <ConsolePreview />
        </div>
        <p className="flex items-center gap-2 text-sm text-white/50"><ShieldCheck className="size-4" /> শুধু অনুমোদিত অ্যাডমিনদের জন্য। প্রতিটি কাজের রেকর্ড রাখা হয়।</p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <BrandLockup tone="light" className="lg:hidden" />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-[26px] font-bold leading-tight">লগইন করুন</h1>
          <p className="mt-1 text-muted">অ্যাডমিন অ্যাকাউন্টের ইমেইল আর পাসওয়ার্ড দিন।</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            {error && (
              <div role="alert" className="flex gap-2.5 rounded-xl border border-loss/30 bg-loss-soft p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-loss" />
                <div>
                  <p className="font-semibold text-loss">{error.title}</p>
                  <p className="mt-0.5 text-navy">{error.next}</p>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[15px]">ইমেইল</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <Input id="email" name="email" type="email" autoComplete="username" autoFocus required placeholder="admin@example.com" className="h-12 border-line bg-white pl-10 text-base" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[15px]">পাসওয়ার্ড</Label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
                  className="h-12 border-line bg-white pl-10 pr-12 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-md text-muted hover:text-navy"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {capsLock && <p className="text-sm text-coin">Caps Lock চালু আছে — পাসওয়ার্ড বড় হাতের অক্ষরে যাচ্ছে।</p>}
            </div>
            <Button className="h-12 w-full rounded-xl bg-navy text-base hover:bg-navy/90" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {busy ? "লগইন হচ্ছে…" : "লগইন করুন"}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted">পাসওয়ার্ড ভুলে গেলে সুপার অ্যাডমিনকে বলুন, তিনি নতুন পাসওয়ার্ড দিতে পারবেন।</p>
        </div>
      </main>
    </div>
  );
}

/** A quiet, decorative sketch of the console itself: sidebar, three totals, a trend and a game switch. */
function ConsolePreview() {
  const tiles = [
    { label: "মোট বেট", bar: "w-16 bg-white/70" },
    { label: "প্লেয়ারকে ফেরত", bar: "w-12 bg-white/45" },
    { label: "কোম্পানির লাভ", bar: "w-14 bg-[#5fd3a6]" },
  ];
  return (
    <div aria-hidden className="mt-10 overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-white/10">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-white/20" />
        <span className="size-2.5 rounded-full bg-white/20" />
        <span className="size-2.5 rounded-full bg-white/20" />
      </div>
      <div className="flex">
        <div className="w-24 shrink-0 space-y-2.5 border-r border-white/10 p-3">
          <span className="block h-2 rounded-full bg-coin/80" />
          {[...Array(5)].map((_, index) => <span key={index} className="block h-2 rounded-full bg-white/15" />)}
        </div>
        <div className="min-w-0 flex-1 space-y-3 p-4">
          <div className="grid grid-cols-3 gap-2.5">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-lg bg-white/[0.06] p-2.5">
                <p className="truncate text-[11px] text-white/60">{tile.label}</p>
                <span className={`mt-2 block h-2.5 rounded-full ${tile.bar}`} />
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-white/[0.06] p-3">
            <svg viewBox="0 0 240 70" className="h-20 w-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="login-trend" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#5fd3a6" stopOpacity="0.35" />
                  <stop offset="1" stopColor="#5fd3a6" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 58 L30 50 L60 54 L90 40 L120 44 L150 30 L180 34 L210 18 L240 12 L240 70 L0 70 Z" fill="url(#login-trend)" />
              <path d="M0 58 L30 50 L60 54 L90 40 L120 44 L150 30 L180 34 L210 18 L240 12" fill="none" stroke="#5fd3a6" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-3 py-2.5">
            <span className="text-[12px] text-white/70">গেম চালু</span>
            <span className="flex h-4 w-7 items-center justify-end rounded-full bg-[#5fd3a6] px-0.5"><span className="size-3 rounded-full bg-white" /></span>
          </div>
        </div>
      </div>
    </div>
  );
}
