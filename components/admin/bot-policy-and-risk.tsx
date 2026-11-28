"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, RotateCcw, Save, Search, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { adminClient } from "@/lib/admin-client";
import { adminFieldErrors, notifyAdminError } from "@/lib/admin-error-notify";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { BOT_FIELDS_BN, GAME_CODES, GAME_NAMES_BN, SOURCE_LABELS_BN, formatCoinsBn, formatDateTimeBn } from "@/lib/house-profit-labels";
import type { BotPolicySettings, HouseProfitGameCode } from "@/types/admin";

const validateBot = (value: BotPolicySettings): Partial<Record<keyof BotPolicySettings, string>> => {
  const errors: Partial<Record<keyof BotPolicySettings, string>> = {};
  for (const [key, meta] of Object.entries(BOT_FIELDS_BN) as Array<[keyof BotPolicySettings, (typeof BOT_FIELDS_BN)[keyof BotPolicySettings]]>) {
    const raw = value[key];
    if (typeof raw === "boolean") continue;
    if (typeof raw === "string") {
      if (!/^\d+$/.test(raw) || BigInt(raw) < 1n) errors[key] = "১ বা তার বেশি পূর্ণ সংখ্যা দিন।";
      continue;
    }
    if (!Number.isFinite(raw)) errors[key] = "একটি সংখ্যা দিন।";
    else if (meta.min !== undefined && raw < meta.min) errors[key] = `${meta.min}-এর কম হতে পারবে না।`;
    else if (meta.max !== undefined && raw > meta.max) errors[key] = `${meta.max}-এর বেশি হতে পারবে না।`;
  }
  if (value.min_bots_per_round > value.max_bots_per_round) errors.min_bots_per_round = "সর্বনিম্ন বট সর্বোচ্চ বটের চেয়ে বেশি হতে পারবে না।";
  return errors;
};

export function BotPolicyCard() {
  const queryClient = useQueryClient();
  const [game, setGame] = useState<HouseProfitGameCode>("default");
  const [form, setForm] = useState<BotPolicySettings | null>(null);
  const [reason, setReason] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  const session = useQuery({ queryKey: ["admin", "session"], queryFn: adminClient.session, staleTime: 60_000 });
  const canManage = session.data ? hasAdminPermission(session.data.identity.role, "house_profit.manage") : false;
  const policy = useQuery({ queryKey: ["bot-policy", game], queryFn: () => adminClient.botPolicy.get(game) });

  // Reset the form whenever fresh server data arrives (adjust state during render).
  const [loadedFrom, setLoadedFrom] = useState<unknown>(null);
  if (policy.data && policy.data !== loadedFrom) {
    setLoadedFrom(policy.data);
    setForm(policy.data.policy);
    setServerErrors({});
  }

  const errors = useMemo(() => (form ? validateBot(form) : {}), [form]);
  const changed = useMemo(() => {
    if (!form || !policy.data) return {} as Partial<BotPolicySettings>;
    return Object.fromEntries(
      (Object.keys(form) as Array<keyof BotPolicySettings>).filter((key) => String(form[key]) !== String(policy.data!.policy[key])).map((key) => [key, form[key]]),
    ) as Partial<BotPolicySettings>;
  }, [form, policy.data]);

  const save = useMutation({
    mutationFn: (payload: { policy?: Partial<BotPolicySettings>; reset_to_default?: boolean }) => adminClient.botPolicy.update(game, { ...payload, reason: reason.trim() }),
    onSuccess: async () => {
      toast.success("বট পলিসি সেভ হয়েছে", { description: "কয়েক সেকেন্ডের মধ্যে নতুন রাউন্ডে কার্যকর হবে।" });
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["bot-policy"] });
    },
    onError: (error) => {
      setServerErrors(adminFieldErrors(error));
      notifyAdminError(error, "সেভ হয়নি");
    },
  });

  const hasChanges = Object.keys(changed).length > 0;
  const hasErrors = Object.keys(errors).length > 0;
  const reasonOk = reason.trim().length >= 3;

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg"><Bot className="size-5 text-sky-600" /> বট ও কুলিং নিয়ম</CardTitle>
            <CardDescription>টেবিলে কয়টি বট থাকবে, টানা বা বড় জয়ের পর প্লেয়ার কতক্ষণ জিতবে না, জ্যাকপট কত ঘন ঘন হবে। সেভ করলেই সাথে সাথে চালু হয়।</CardDescription>
          </div>
          <div className="w-full md:w-72"><AdminSelect label="গেম" value={game} onValueChange={(next) => setGame(next as HouseProfitGameCode)} options={GAME_CODES.map((code) => ({ value: code, label: GAME_NAMES_BN[code] }))} /></div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {policy.isError && <AdminErrorAlert error={policy.error} onRetry={() => void policy.refetch()} compact />}
        {policy.isLoading && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> লোড হচ্ছে…</p>}
        {policy.data && form && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant={policy.data.source === "game" ? "default" : "secondary"}>{SOURCE_LABELS_BN[policy.data.source].label}</Badge>
              <span className="text-slate-500">{SOURCE_LABELS_BN[policy.data.source].hint}</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(Object.keys(BOT_FIELDS_BN) as Array<keyof BotPolicySettings>).map((key) => {
                const meta = BOT_FIELDS_BN[key];
                const value = form[key];
                const error = errors[key] ?? serverErrors[key];
                const id = `bot-${key}`;
                return (
                  <div key={key} className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor={id} className="text-sm font-semibold">{meta.label}{meta.unit ? <span className="ml-1 font-normal text-slate-500">({meta.unit})</span> : null}</Label>
                      {typeof value === "boolean" && <Switch id={id} checked={value} disabled={!canManage} onCheckedChange={(checked) => setForm({ ...form, [key]: checked })} />}
                    </div>
                    {typeof value !== "boolean" && (
                      <Input
                        id={id}
                        type={typeof value === "string" ? "text" : "number"}
                        inputMode={typeof value === "string" ? "numeric" : "decimal"}
                        min={meta.min}
                        max={meta.max}
                        step={meta.step}
                        disabled={!canManage}
                        aria-invalid={Boolean(error)}
                        value={typeof value === "string" ? value : Number.isFinite(value) ? value : ""}
                        onChange={(event) => setForm({ ...form, [key]: typeof value === "string" ? event.target.value.replace(/[^\d]/g, "") : event.target.value === "" ? Number.NaN : Number(event.target.value) })}
                      />
                    )}
                    {typeof value === "string" && !error && <p className="text-xs text-slate-500">= {formatCoinsBn(value)} কয়েন</p>}
                    <p className="text-xs leading-relaxed text-slate-500">{meta.help}</p>
                    {key === "enabled" && value === false && <p className="rounded-md bg-rose-50 p-2 text-xs text-rose-700">এটি বন্ধ থাকলে এই গেমে লাভ নিয়ন্ত্রণ একেবারেই কাজ করবে না।</p>}
                    {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
                  </div>
                );
              })}
            </div>
            {canManage && (
              <div className="space-y-3 rounded-lg border border-sky-100 bg-sky-50/40 p-4">
                <Label htmlFor="bot-reason" className="font-semibold">পরিবর্তনের কারণ</Label>
                <Textarea id="bot-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="যেমন: টেবিল ফাঁকা দেখাচ্ছিল, তাই বট বাড়ানো হলো" />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!hasChanges || hasErrors || !reasonOk || save.isPending} onClick={() => save.mutate({ policy: changed })}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />} সেভ করুন</Button>
                  <Button variant="outline" disabled={!hasChanges} onClick={() => setForm(policy.data!.policy)}><RotateCcw /> বদল বাতিল</Button>
                  {game !== "default" && policy.data.source === "game" && <Button variant="outline" disabled={!reasonOk || save.isPending} onClick={() => save.mutate({ reset_to_default: true })}>ডিফল্টে ফেরান</Button>}
                </div>
                {hasErrors && <p className="text-xs font-medium text-rose-600">লাল চিহ্নিত ঘরগুলো ঠিক করুন।</p>}
                {hasChanges && !reasonOk && <p className="text-xs text-slate-500">সেভ করতে কমপক্ষে ৩ অক্ষরের কারণ লিখুন।</p>}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function PlayerRiskCard() {
  const [input, setInput] = useState("");
  const [userId, setUserId] = useState("");
  const [reason, setReason] = useState("");
  const [flags, setFlags] = useState({ reset_cooling: false, reset_win_streak: false, reset_jackpot_lock: false, reset_lifetime_net: false });
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: ["admin", "session"], queryFn: adminClient.session, staleTime: 60_000 });
  const canReset = session.data ? hasAdminPermission(session.data.identity.role, "game.runtime.control") : false;

  const risk = useQuery({ queryKey: ["player-risk", userId], queryFn: () => adminClient.playerRisk.get(userId), enabled: Boolean(userId) });
  const reset = useMutation({
    mutationFn: () => adminClient.playerRisk.reset(userId, { ...flags, reason: reason.trim() }),
    onSuccess: async () => {
      toast.success("প্লেয়ারের অবস্থা রিসেট হয়েছে");
      setFlags({ reset_cooling: false, reset_win_streak: false, reset_jackpot_lock: false, reset_lifetime_net: false });
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["player-risk", userId] });
    },
    onError: (error) => notifyAdminError(error, "রিসেট হয়নি"),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setUserId(input.trim());
  };
  const anyFlag = Object.values(flags).some(Boolean);
  const data = risk.data;
  const net = data ? BigInt(data.lifetime_net_profit) : 0n;
  const windowNet = data ? BigInt(data.window_net_profit) : 0n;

  const FLAG_LABELS: Record<keyof typeof flags, string> = {
    reset_cooling: "কুলিং শেষ করে দিন (আবার জিততে পারবে)",
    reset_win_streak: "টানা জয়ের গণনা শূন্য করুন",
    reset_jackpot_lock: "জ্যাকপট লক তুলে দিন",
    reset_lifetime_net: "আজীবন লাভ/লস শূন্য ধরুন (লাভে থাকার জন্য আটকানো বন্ধ হবে)",
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><UserRound className="size-5 text-emerald-600" /> প্লেয়ারের অবস্থা</CardTitle>
        <CardDescription>কোনো প্লেয়ার কেন জিতছে না বা কেন বেশি জিতছে তা দেখুন, দরকার হলে রিসেট করুন। প্লেয়ার আইডি Platform Users পেজে পাবেন।</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={submit} className="flex gap-2">
          <Input value={input} onChange={(event) => setInput(event.target.value)} placeholder="প্লেয়ার আইডি লিখুন" aria-label="প্লেয়ার আইডি" />
          <Button disabled={!input.trim()}><Search /> খুঁজুন</Button>
        </form>
        {risk.isError && <AdminErrorAlert error={risk.error} onRetry={() => void risk.refetch()} compact />}
        {risk.isLoading && userId && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> খোঁজা হচ্ছে…</p>}
        {data && (
          <div className="space-y-4">
            {!data.has_history && <p className="text-sm text-slate-500">এই প্লেয়ার এখনো কোনো সেটেল হওয়া রাউন্ডে খেলেনি।</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Stat label="কুলিং বাকি" value={`${data.cooling_remaining.toLocaleString("bn-BD")} রাউন্ড`} hint={data.cooling_remaining > 0 ? "এই সময়ে প্লেয়ারের অপশন জিতবে না।" : "কুলিং নেই।"} />
              <Stat label="টানা জয়" value={data.win_streak.toLocaleString("bn-BD")} hint="টানা কতবার জিতেছে।" />
              <Stat label="জ্যাকপট লক বাকি" value={`${data.jackpot_cooldown_remaining.toLocaleString("bn-BD")} রাউন্ড`} hint="এই সময়ে জ্যাকপট পাবে না।" />
              <Stat label="আজীবন বেট" value={`${formatCoinsBn(data.lifetime_wagered)} কয়েন`} hint={`মোট জিতেছে ${formatCoinsBn(data.lifetime_payout)} কয়েন`} />
              <Stat label="আজীবন প্লেয়ারের লাভ/লস" value={`${net > 0n ? "+" : ""}${formatCoinsBn(data.lifetime_net_profit)} কয়েন`} hint={data.is_lifetime_profitable ? "প্লেয়ার লাভে আছে।" : net < 0n ? "প্লেয়ার লসে আছে।" : "সমান।"} tone={net > 0n ? "text-rose-600" : "text-emerald-600"} />
              <Stat label={`শেষ ${data.window_days.toLocaleString("bn-BD")} দিনের লাভ/লস`} value={`${windowNet > 0n ? "+" : ""}${formatCoinsBn(data.window_net_profit)} কয়েন`} hint={data.is_net_loser ? "হারানো প্লেয়ার হিসেবে কিছু বাড়তি সুযোগ পাবে।" : "বাড়তি সুযোগ পাবে না।"} />
            </div>
            {data.updated_at && <p className="text-xs text-slate-400">শেষ আপডেট: {formatDateTimeBn(data.updated_at)}</p>}
            {canReset && data.has_history && (
              <div className="space-y-3 rounded-lg border border-emerald-100 bg-emerald-50/40 p-4">
                <p className="text-sm font-semibold">কী রিসেট করবেন?</p>
                {(Object.keys(flags) as Array<keyof typeof flags>).map((key) => (
                  <label key={key} className="flex items-center gap-3 text-sm"><Switch checked={flags[key]} onCheckedChange={(checked) => setFlags({ ...flags, [key]: checked })} />{FLAG_LABELS[key]}</label>
                ))}
                <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="কারণ লিখুন (যেমন: সাপোর্ট টিকিট #১২৩)" />
                <Button disabled={!anyFlag || reason.trim().length < 3 || reset.isPending} onClick={() => reset.mutate()}>{reset.isPending ? <Loader2 className="animate-spin" /> : <RotateCcw />} রিসেট করুন</Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${tone ?? "text-slate-950"}`}>{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
