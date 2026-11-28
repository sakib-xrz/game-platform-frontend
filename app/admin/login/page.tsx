"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { BrandLockup, BrandMark } from "@/components/admin/brand";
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
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <BrandLockup size="lg" />
        <div className="my-auto max-w-md py-10">
          <h2 className="text-[32px] font-bold leading-tight">পুরো গেমের লাভ-লস এক জায়গা থেকে।</h2>
          <p className="mt-3 text-white/70">প্রতিটি সংখ্যা কোথা থেকে এলো, তা ধাপে ধাপে দেখা যায়। নিচের মতো:</p>
          <figure className="mt-8 rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/10">
            <figcaption className="mb-3 text-sm text-white/60">উদাহরণ: একদিনের হিসাব</figcaption>
            <dl className="space-y-2 text-[15px]">
              <div className="flex justify-between"><dt className="text-white/80">প্লেয়াররা বেট করেছে</dt><dd className="font-semibold">10,000</dd></div>
              <div className="flex justify-between"><dt className="text-white/80">জিতে ফেরত পেয়েছে</dt><dd className="font-semibold">− 4,000</dd></div>
              <div className="flex justify-between"><dt className="text-white/80">বাতিল রাউন্ডের রিফান্ড</dt><dd className="font-semibold">− 0</dd></div>
              <div className="flex justify-between border-t border-white/15 pt-2 text-lg"><dt>কোম্পানির লাভ</dt><dd className="font-bold text-[#5fd3a6]">6,000</dd></div>
            </dl>
          </figure>
        </div>
        <p className="text-sm text-white/50">শুধু অনুমোদিত অ্যাডমিনদের জন্য। প্রতিটি কাজের রেকর্ড রাখা হয়।</p>
        <BrandMark className="pointer-events-none absolute -bottom-24 -right-24 size-80 opacity-[0.07]" />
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
