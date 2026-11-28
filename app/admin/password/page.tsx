"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, Section } from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-client";
import { describeAdminError } from "@/lib/admin-error-notify";

export default function ChangeAdminPasswordPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const longEnough = next.length >= 12;
  const matches = next.length > 0 && next === confirm;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!longEnough || !matches) return;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await adminFetch("/auth/password/change", { method: "POST", body: JSON.stringify({ current_password: data.get("current_password"), new_password: next }) });
      router.replace("/admin");
      router.refresh();
    } catch (reason) {
      const info = describeAdminError(reason);
      setError(`${info.title} — ${info.next}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="পাসওয়ার্ড বদলান" description="নিরাপত্তার জন্য কমপক্ষে ১২ অক্ষরের, অন্য কোথাও ব্যবহার করেননি এমন পাসওয়ার্ড দিন।" />
      <Section>
        <form onSubmit={submit} className="space-y-5">
          {error && <p role="alert" className="rounded-xl border border-loss/30 bg-loss-soft p-3 text-sm text-loss">{error}</p>}
          <div className="space-y-2">
            <Label htmlFor="current_password">বর্তমান পাসওয়ার্ড</Label>
            <Input id="current_password" name="current_password" type="password" autoComplete="current-password" required className="h-11" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new_password">নতুন পাসওয়ার্ড</Label>
            <Input id="new_password" type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} required className="h-11" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm_password">নতুন পাসওয়ার্ড আবার লিখুন</Label>
            <Input id="confirm_password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required className="h-11" />
          </div>
          <ul className="space-y-1 text-sm" aria-live="polite">
            <Rule ok={longEnough} text="কমপক্ষে ১২ অক্ষর" />
            <Rule ok={matches} text="দুবার একই পাসওয়ার্ড" />
          </ul>
          <Button className="h-11 w-full bg-navy hover:bg-navy/90 sm:w-auto" disabled={busy || !longEnough || !matches}>
            {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
            {busy ? "বদলানো হচ্ছে…" : "পাসওয়ার্ড বদলান"}
          </Button>
        </form>
      </Section>
    </div>
  );
}

function Rule({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className={ok ? "flex items-center gap-1.5 text-ledger" : "flex items-center gap-1.5 text-muted"}>
      {ok ? <Check className="size-4" /> : <X className="size-4" />} {text}
    </li>
  );
}
