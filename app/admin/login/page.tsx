"use client";

import { useState, type FormEvent } from "react";
import { adminErrorInfo } from "@/lib/admin-errors-bn";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminLoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
      const body = await response.json().catch(() => null) as { code?: string; message?: string; data?: { identity?: { force_password_change?: boolean } } } | null;
      if (!response.ok) { const info = adminErrorInfo(body?.code, response.status); setError(`${info.title} — ${info.next}`); return; }
      router.replace(body?.data?.identity?.force_password_change ? "/admin/password" : "/admin"); router.refresh();
    } catch { const info = adminErrorInfo("NETWORK_ERROR", 0); setError(`${info.title} — ${info.next}`); } finally { setBusy(false); }
  }
  return <div className="admin-root grid min-h-dvh place-items-center bg-slate-950 p-4"><Card className="w-full max-w-md border-slate-800"><CardHeader className="text-center"><div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-slate-950 text-white"><LockKeyhole /></div><CardTitle className="text-2xl">অ্যাডমিন লগইন</CardTitle><CardDescription>আপনার গেম প্ল্যাটফর্ম অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।</CardDescription></CardHeader><form onSubmit={submit}><CardContent className="space-y-4">{error && <Alert variant="destructive"><AlertTitle>লগইন হয়নি</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}<div className="space-y-2"><Label htmlFor="email">ইমেইল</Label><Input id="email" name="email" type="email" autoComplete="username" required /></div><div className="space-y-2"><Label htmlFor="password">পাসওয়ার্ড</Label><Input id="password" name="password" type="password" autoComplete="current-password" required /></div></CardContent><CardFooter className="mt-6"><Button className="w-full" size="lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <LockKeyhole />}{busy ? "লগইন হচ্ছে…" : "লগইন করুন"}</Button></CardFooter></form></Card></div>;
}
