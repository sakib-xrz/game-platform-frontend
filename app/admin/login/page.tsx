"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminErrorInfo } from "@/lib/admin-errors-bn";

export default function AdminLoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(420px,520px)]">
      <div className="hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-coin text-lg font-bold">গে</span>
          <span className="text-lg font-semibold">গেম প্ল্যাটফর্ম</span>
        </div>
        <div className="max-w-md">
          <p className="text-3xl font-bold leading-snug">বেট − প্লেয়ারকে ফেরত = কোম্পানির লাভ</p>
          <p className="mt-3 text-white/70">প্রতিটি সংখ্যার পেছনের হিসাব এক নজরে, আর প্রতিটি নিয়ম আপনার নিয়ন্ত্রণে।</p>
        </div>
        <p className="text-sm text-white/50">শুধু অনুমোদিত অ্যাডমিনদের জন্য।</p>
      </div>

      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-coin text-lg font-bold text-white">গে</span>
            <span className="text-lg font-semibold">গেম প্ল্যাটফর্ম</span>
          </div>
          <h1 className="text-2xl font-bold">অ্যাডমিন লগইন</h1>
          <p className="mt-1 text-muted">আপনার অ্যাডমিন ইমেইল আর পাসওয়ার্ড দিন।</p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate={false}>
            {error && (
              <div role="alert" className="rounded-xl border border-loss/30 bg-loss-soft p-3 text-sm">
                <p className="font-semibold text-loss">{error.title}</p>
                <p className="mt-0.5 text-navy">{error.next}</p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">ইমেইল</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required className="h-11 text-base" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">পাসওয়ার্ড</Label>
              <div className="relative">
                <Input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required className="h-11 pr-11 text-base" />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-navy"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <Button className="h-11 w-full bg-navy text-base hover:bg-navy/90" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <LockKeyhole />}
              {busy ? "লগইন হচ্ছে…" : "লগইন করুন"}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
