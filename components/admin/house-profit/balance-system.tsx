"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, RotateCcw, Send } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Coins, ProfitLoss, ResponsiveTable, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { adminFieldErrors, notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatCoinsShort, formatDateTime, formatPct } from "@/lib/admin-format";
import { isGameApprovalExempt } from "@/lib/admin-permissions";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { cn } from "@/lib/utils";
import type { HouseBalanceSettings, PacingMode, WinStyle } from "@/types/admin";

const PACING_OPTIONS: Array<{ value: PacingMode; label: string }> = [
  { value: "daily_margin", label: "প্রতিদিন সামান্য লাভ (প্রস্তাবিত)" },
  { value: "monthly_target", label: "মাসিক নির্দিষ্ট লাভের লক্ষ্য" },
];

const WIN_STYLE_OPTIONS: Array<{ value: WinStyle; label: string }> = [
  { value: "frequent_small", label: "ঘন ঘন ছোট জয়" },
  { value: "balanced", label: "স্বাভাবিক (গেমের নিজস্ব ধরন)" },
  { value: "rare_big", label: "মাঝে মাঝে বড় জয়" },
];

type Key = keyof HouseBalanceSettings;
type FieldMeta = { label: string; help: string; kind: "coins" | "signed" | "pct" | "pct_nullable" | "bool" | "style" | "mode" | "margin" };

const FIELDS: Record<Key, FieldMeta> = {
  enabled: { label: "ব্যালেন্স সিস্টেম চালু", help: "চালু থাকলে সব গেম ন্যায্য odds-এ চলে, আর ফেরতের হার “লাভের নিয়ম” অনুযায়ী নিজে থেকে ঠিক হয়। প্ল্যান, প্লেয়ারের জয়ের টার্গেট আর পুরনো নিয়ম তখন কাজ করে না।", kind: "bool" },
  pacing_mode: { label: "লাভের নিয়ম", help: "প্রতিদিন সামান্য লাভ: প্রতিটি দিন শেষে কোম্পানি মোট বেটের ছোট একটা অংশ রাখার চেষ্টা করে, বাকিটা প্লেয়াররা ফেরত পায়। দিনের মধ্যে কোম্পানি বেশি লাভে চলে গেলে প্লেয়াররা বেশি জেতে, প্লেয়াররা এগিয়ে গেলে কম। কোনো নির্দিষ্ট অঙ্ক লাগে না।", kind: "mode" },
  target_margin_pct: { label: "দিনশেষে কোম্পানির লাভ (বেটের %)", help: "প্রতি 100 কয়েন বেটে কোম্পানি দিনশেষে গড়ে কত রাখবে। যেমন 3 মানে প্লেয়াররা গড়ে 97 ফেরত পায়। কম দিলে প্লেয়াররা বেশি জেতে। ঋণাত্মক দিলে (যেমন -2) কোম্পানি ইচ্ছা করে লসে চলে, প্লেয়াররা গড়ে বেটের চেয়ে বেশি পায় (102)। দৈনিক লস সীমা তখনও খাটে।", kind: "margin" },
  use_round_cap: { label: "এক রাউন্ডে সর্বোচ্চ পেআউট সীমা", help: "বন্ধ থাকলে কোনো নির্দিষ্ট সর্বোচ্চ জয় নেই, যত বড়ই হোক জিততে পারে। শুধু দিনের লস সীমা কোম্পানিকে রক্ষা করে। চালু করলে প্রতিটি গেমের “রাউন্ডে সর্বোচ্চ পেআউট” খাটবে।", kind: "bool" },
  monthly_profit_target_coins: { label: "মাসিক লাভের লক্ষ্য", help: "এক মাসে কোম্পানি সব গেম মিলিয়ে মোট কত লাভ রাখবে। লক্ষ্যের আগে থাকলে প্লেয়ার বেশি ফেরত পায়, পিছিয়ে থাকলে কম।", kind: "coins" },
  global_daily_loss_limit_coins: { label: "দৈনিক সর্বোচ্চ লস (সব গেম মিলিয়ে)", help: "এক দিনে সব গেম মিলিয়ে কোম্পানির লস এর বেশি হবে না। সীমার কাছে গেলে শুধু বড় জয় বন্ধ হয়, ছোট জয় চলতে থাকে।", kind: "coins" },
  win_style: { label: "জয়ের ধরন", help: "একই ফেরতের হারে জয়গুলো কেমন হবে: অনেকে অল্প করে জিতবে, নাকি কম জনে বড় করে।", kind: "style" },
  rtp_min_pct: { label: "সর্বনিম্ন ফেরত %", help: "কোম্পানি দিনের লক্ষ্য থেকে পিছিয়ে থাকলেও প্লেয়াররা এর কম ফেরত পাবে না।", kind: "pct" },
  rtp_max_pct: { label: "সর্বোচ্চ ফেরত %", help: "কোম্পানি দিনের মধ্যে বেশি লাভে চলে গেলে প্লেয়ারদের সর্বোচ্চ এই হারে ফেরত দেওয়া হয়, যতক্ষণ না দিনটা আবার লক্ষ্যে আসে। 100%-এর বেশি মানে আগের রাউন্ডগুলোর বাড়তি লাভ প্লেয়ারদের ফেরত যাচ্ছে।", kind: "pct" },
  month_floor_coins: { label: "মাসের নিচের সীমা", help: "মাসের শুরু থেকে এ পর্যন্ত কোম্পানির লাভ এর নিচে নামবে না। ঋণাত্মক হলে মাসে সর্বোচ্চ ততটা লস হতে পারে।", kind: "signed" },
  rtp_override_pct: { label: "ফেরত % হাতে ঠিক করা (ঐচ্ছিক)", help: "খালি রাখলে সিস্টেম নিজে হিসাব করে। কোনো মান দিলে স্বয়ংক্রিয় হিসাব বাদ দিয়ে সব সময় এই হার চলবে।", kind: "pct_nullable" },
};

const mainFields = (mode: PacingMode): Key[] =>
  mode === "daily_margin"
    ? ["enabled", "pacing_mode", "target_margin_pct", "global_daily_loss_limit_coins", "win_style"]
    : ["enabled", "pacing_mode", "monthly_profit_target_coins", "global_daily_loss_limit_coins", "win_style"];
const ADVANCED: Key[] = ["use_round_cap", "rtp_min_pct", "rtp_max_pct", "month_floor_coins", "rtp_override_pct"];

const validate = (form: HouseBalanceSettings): Partial<Record<Key, string>> => {
  const errors: Partial<Record<Key, string>> = {};
  const pctOk = (value: number) => Number.isFinite(value) && value >= 80 && value <= 130;
  if (!Number.isFinite(form.target_margin_pct) || form.target_margin_pct < -10 || form.target_margin_pct > 20) errors.target_margin_pct = "-10 থেকে 20-এর মধ্যে দিন";
  if (!/^\d+$/.test(form.monthly_profit_target_coins)) errors.monthly_profit_target_coins = "পূর্ণ সংখ্যা দিন";
  if (!/^\d+$/.test(form.global_daily_loss_limit_coins)) errors.global_daily_loss_limit_coins = "পূর্ণ সংখ্যা দিন";
  if (!/^-?\d+$/.test(form.month_floor_coins)) errors.month_floor_coins = "পূর্ণ সংখ্যা দিন (ঋণাত্মক হতে পারে)";
  if (!pctOk(form.rtp_min_pct)) errors.rtp_min_pct = "80 থেকে 130-এর মধ্যে দিন";
  if (!pctOk(form.rtp_max_pct)) errors.rtp_max_pct = "80 থেকে 130-এর মধ্যে দিন";
  if (!errors.rtp_min_pct && !errors.rtp_max_pct && form.rtp_min_pct > form.rtp_max_pct) errors.rtp_min_pct = "সর্বনিম্ন সর্বোচ্চের চেয়ে বেশি হতে পারে না";
  if (form.rtp_override_pct !== null && !pctOk(form.rtp_override_pct)) errors.rtp_override_pct = "80 থেকে 130-এর মধ্যে দিন, বা খালি রাখুন";
  return errors;
};

export function BalanceSystem() {
  const identity = useAdminIdentity();
  const canManage = isGameApprovalExempt(identity.role);
  const queryClient = useQueryClient();
  const dashboard = useQuery({ queryKey: ["house-balance"], queryFn: adminClient.houseBalance.dashboard, refetchInterval: 30_000 });
  const [form, setForm] = useState<HouseBalanceSettings | null>(null);
  const [reason, setReason] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  // Reset the form when the saved settings change (not on every 30 s refresh).
  const savedKey = dashboard.data ? JSON.stringify(dashboard.data.config) : null;
  const [loadedFrom, setLoadedFrom] = useState<string | null>(null);
  if (savedKey && savedKey !== loadedFrom) {
    setLoadedFrom(savedKey);
    setForm(dashboard.data!.config);
    setServerErrors({});
  }

  const errors = useMemo(() => (form ? validate(form) : {}), [form]);
  const changed = useMemo(() => {
    if (!form || !dashboard.data) return {} as Partial<HouseBalanceSettings>;
    const saved = dashboard.data.config;
    return Object.fromEntries((Object.keys(form) as Key[]).filter((key) => String(form[key]) !== String(saved[key])).map((key) => [key, form[key]])) as Partial<HouseBalanceSettings>;
  }, [form, dashboard.data]);
  const changedCount = Object.keys(changed).length;
  const hasErrors = Object.keys(errors).length > 0;
  const reasonOk = reason.trim().length >= 3;

  const save = useMutation({
    mutationFn: () => adminClient.houseBalance.update({ config: changed, reason: reason.trim() }),
    onSuccess: async () => {
      toast.success("সেভ হয়েছে", { description: "কয়েক সেকেন্ডের মধ্যে পরের রাউন্ড থেকে কাজ করবে।" });
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["house-balance"] });
    },
    onError: (error) => {
      setServerErrors(adminFieldErrors(error));
      notifyAdminError(error, "সেভ হয়নি");
    },
  });

  if (dashboard.isError) return <AdminErrorAlert error={dashboard.error} onRetry={() => void dashboard.refetch()} />;
  if (!dashboard.data || !form) return <SkeletonBlock className="h-[32rem] w-full" />;
  const data = dashboard.data;
  const { month, pacing, limits, players } = data;
  const set = <K extends Key>(key: K, value: HouseBalanceSettings[K]) => setForm((current) => (current ? { ...current, [key]: value } : current));
  const progressPct = Number(month.target) > 0 ? Math.max(0, Math.min(100, (Number(month.profit) / Number(month.target)) * 100)) : 0;
  const pacePct = (month.days_elapsed / month.days_in_month) * 100;
  const ahead = BigInt(pacing.ahead_by) >= 0n;
  const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
  const savedDaily = data.config.pacing_mode === "daily_margin";
  const todayOwed = BigInt(data.today.owed_to_players);
  const largestWorst = limits.games.reduce((max, game) => (BigInt(game.worst_single_net_win) > max ? BigInt(game.worst_single_net_win) : max), 0n);

  const field = (key: Key) => {
    const meta = FIELDS[key];
    const value = form[key];
    const error = errors[key] ?? serverErrors[key];
    const id = `hb-${key}`;
    return (
      <div key={key} className={cn("rounded-xl border p-4", error ? "border-loss/50 bg-loss-soft/40" : key in changed ? "border-coin/50 bg-coin-soft/50" : "border-line")}>
        <div className="flex items-start justify-between gap-3">
          <label htmlFor={id} className="font-semibold leading-snug">{meta.label}</label>
          {meta.kind === "bool" && <Switch id={id} checked={Boolean(value)} disabled={!canManage} onCheckedChange={(checked) => set(key, checked as never)} />}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted">{meta.help}</p>
        {meta.kind === "mode" && (
          <div className="mt-3">
            <AdminSelect label={meta.label} value={String(value)} disabled={!canManage} onValueChange={(next) => set(key, next as never)} options={PACING_OPTIONS} />
          </div>
        )}
        {meta.kind === "margin" && (
          <div className="mt-3">
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min={-10}
              max={20}
              step={0.5}
              disabled={!canManage}
              value={Number.isFinite(value as number) ? String(value) : ""}
              aria-invalid={Boolean(error)}
              onChange={(event) => set(key, (event.target.value === "" ? Number.NaN : Number(event.target.value)) as never)}
              className="h-11 text-base"
            />
            {!error && Number.isFinite(value as number) && <p className="mt-1 text-sm text-muted">প্লেয়াররা গড়ে {formatPct(100 - Number(value))} ফেরত পাবে</p>}
          </div>
        )}
        {meta.kind === "style" && (
          <div className="mt-3">
            <AdminSelect label={meta.label} value={String(value)} disabled={!canManage} onValueChange={(next) => set(key, next as never)} options={WIN_STYLE_OPTIONS} />
          </div>
        )}
        {(meta.kind === "coins" || meta.kind === "signed") && (
          <div className="mt-3">
            <Input
              id={id}
              inputMode="numeric"
              disabled={!canManage}
              value={String(value)}
              aria-invalid={Boolean(error)}
              onChange={(event) => set(key, (meta.kind === "signed" ? event.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "") : event.target.value.replace(/[^\d]/g, "")) as never)}
              className="h-11 text-base"
            />
            {!error && <p className="mt-1 text-sm text-muted">= {formatCoins(String(value))} কয়েন</p>}
          </div>
        )}
        {(meta.kind === "pct" || meta.kind === "pct_nullable") && (
          <div className="mt-3">
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min={80}
              max={130}
              step={0.1}
              disabled={!canManage}
              placeholder={meta.kind === "pct_nullable" ? "খালি = স্বয়ংক্রিয়" : undefined}
              value={value === null ? "" : Number.isFinite(value as number) ? String(value) : ""}
              aria-invalid={Boolean(error)}
              onChange={(event) => set(key, (event.target.value === "" ? (meta.kind === "pct_nullable" ? null : Number.NaN) : Number(event.target.value)) as never)}
              className="h-11 text-base"
            />
          </div>
        )}
        {error && <p className="mt-2 text-sm font-medium text-loss">{error}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className={cn("rounded-2xl border p-4", data.config.enabled ? "border-ledger/40 bg-white" : "border-coin/50 bg-coin-soft/40")}>
        <p className="font-semibold text-navy">{data.config.enabled ? "ব্যালেন্স সিস্টেম চালু আছে" : "ব্যালেন্স সিস্টেম বন্ধ আছে"}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {data.config.enabled
            ? data.config.rtp_override_pct !== null
              ? `এখন হাতে ঠিক করা ফেরতের হার ${formatPct(data.config.rtp_override_pct)} চলছে।`
              : savedDaily
                ? data.config.target_margin_pct < 0
                  ? `এখন প্লেয়াররা ${formatPct(pacing.rtp_in_use_pct, 2)} ফেরতের হারে খেলছে। লক্ষ্য: দিনশেষে প্লেয়াররা বেটের চেয়ে ${formatPct(-data.config.target_margin_pct)} বেশি পাবে, কোম্পানি ততটুকু লসে থাকবে (দৈনিক লস সীমার মধ্যে)। হারটা প্রতি মিনিটে নিজে থেকে ঠিক হয়।`
                  : `এখন প্লেয়াররা ${formatPct(pacing.rtp_in_use_pct, 2)} ফেরতের হারে খেলছে। লক্ষ্য: দিনশেষে কোম্পানি বেটের ${formatPct(data.config.target_margin_pct)} রাখবে, বাকিটা প্লেয়ারদের। হারটা প্রতি মিনিটে নিজে থেকে ঠিক হয়।`
                : `এখন প্লেয়াররা গড়ে ${formatPct(pacing.rtp_in_use_pct, 2)} ফেরত পাচ্ছে। মাসের লাভ লক্ষ্যের দিকে রাখতে এই হার প্রতি কয়েক মিনিটে নিজে থেকে বদলায়।`
            : `গেমগুলো এখন “নিয়ম সেটিং”-এর পুরনো ফেরতের হারে (${formatPct(pacing.rtp_in_use_pct)}) চলছে। চালু করলে ${formatPct(pacing.mode_rtp_pct, 2)} চলবে।`}
        </p>
      </div>

      {savedDaily && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="আজ কোম্পানির লাভ"
            value={<ProfitLoss value={data.today.profit} />}
            hint={<>আজ মোট বেট <Coins value={data.today.wagered} /></>}
            tone={BigInt(data.today.profit) < 0n ? "loss" : "profit"}
          />
          <StatCard
            label="আজ প্লেয়াররা ফেরত পেয়েছে"
            value={data.today.actual_rtp_pct === null ? "—" : formatPct(data.today.actual_rtp_pct, 2)}
            hint={`লক্ষ্য ${formatPct(data.today.base_rtp_pct)}`}
          />
          <StatCard
            label="দিনের লক্ষ্যে আসতে"
            value={todayOwed >= 0n ? <span className="text-ledger">প্লেয়ারদের পাওনা <Coins value={data.today.owed_to_players} /></span> : <span className="text-loss">কোম্পানির ঘাটতি <Coins value={data.today.owed_to_players.replace(/^-/, "")} /></span>}
            hint={`তাই এখন ফেরতের হার ${formatPct(data.today.paced_rtp_pct, 1)}`}
          />
          <StatCard
            label="আজ লাভে আছে"
            value={players.today.players ? `${players.today.ahead} / ${players.today.players} জন` : "—"}
            hint="আজ খেলেছে এমন আসল প্লেয়ার"
          />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="এ মাসে কোম্পানির লাভ"
          value={<ProfitLoss value={month.profit} />}
          hint={savedDaily ? <>মোট বেট <Coins value={month.wagered} /></> : <>লক্ষ্য <Coins value={month.target} /> · {Math.round(progressPct)}% পূরণ</>}
          tone={BigInt(month.profit) < 0n ? "loss" : "profit"}
        />
        {!savedDaily && <StatCard
          label="লক্ষ্যের তুলনায়"
          value={ahead ? <span className="text-ledger">আগে <Coins value={pacing.ahead_by} /></span> : <span className="text-loss">পিছিয়ে <Coins value={pacing.ahead_by.replace(/^-/, "")} /></span>}
          hint={<>আজ পর্যন্ত সোজা হিসাবে থাকার কথা <Coins value={pacing.pace_profit} /></>}
          tone={ahead ? "neutral" : "warn"}
        />}
        <StatCard label="প্লেয়ার এ মাসে ফেরত পেয়েছে" value={month.rtp_pct === null ? "—" : formatPct(month.rtp_pct, 2)} hint={<>মোট বেট <Coins value={month.wagered} /></>} />
        <StatCard
          label="আজকের লসের জায়গা বাকি"
          value={<Coins value={limits.global_loss_room} />}
          hint={<>আজ লস হয়েছে <Coins value={limits.today_loss_used} />, সীমা <Coins value={data.config.global_daily_loss_limit_coins} /></>}
          tone={BigInt(limits.global_loss_room) === 0n ? "loss" : "neutral"}
        />
      </div>

      {!savedDaily && <div className="rounded-2xl border border-line bg-white p-4">
        <div className="flex justify-between text-sm text-muted">
          <span>মাসিক লক্ষ্যের অগ্রগতি</span>
          <span>মাসের {Math.round(pacePct)}% সময় গেছে</span>
        </div>
        <div className="relative mt-2 h-3 rounded-full bg-paper" role="img" aria-label={`লক্ষ্যের ${Math.round(progressPct)}% পূরণ, মাসের ${Math.round(pacePct)}% সময় গেছে`}>
          <div className="h-3 rounded-full bg-ledger" style={{ width: `${progressPct}%` }} />
          <div className="absolute top-[-3px] h-[18px] w-0.5 bg-navy" style={{ left: `${Math.min(100, pacePct)}%` }} title="আজ পর্যন্ত যেখানে থাকার কথা" />
        </div>
      </div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {!canManage && <p className="rounded-xl bg-paper p-3 text-sm">শুধু সুপার অ্যাডমিন বা গেম অপারেটর এই সেটিং বদলাতে পারেন। আপনি শুধু দেখতে পারবেন।</p>}
          <div className="grid gap-4">{mainFields(form.pacing_mode).map(field)}</div>
          <div className="rounded-xl border border-line">
            <button type="button" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((open) => !open)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
              <span>
                <span className="block font-semibold">উন্নত সেটিং</span>
                <span className="block text-sm text-muted">রাউন্ডে সর্বোচ্চ পেআউট, ফেরতের সীমা, মাসের নিচের সীমা আর হাতে ঠিক করা ফেরত। সাধারণত বদলানোর দরকার হয় না।</span>
              </span>
              <ChevronDown className={cn("size-5 shrink-0 transition-transform", advancedOpen && "rotate-180")} />
            </button>
            {advancedOpen && <div className="grid gap-4 border-t border-line p-4">{ADVANCED.map(field)}</div>}
          </div>
          {canManage && (
            <div className="rounded-2xl border border-line bg-white p-4">
              <label htmlFor="hb-reason" className="font-semibold">কেন বদলাচ্ছেন?</label>
              <Textarea id="hb-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={2} className="mt-2 text-base" placeholder="যেমন: দিনশেষে কোম্পানির লাভ 3% রাখা হলো" />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" disabled={!changedCount || hasErrors || !reasonOk || save.isPending} onClick={() => save.mutate()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 font-medium text-white disabled:opacity-40">
                  {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} সেভ করে চালু করুন
                </button>
                <button type="button" disabled={!changedCount} onClick={() => setForm(data.config)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 disabled:opacity-40">
                  <RotateCcw className="size-4" /> বদল বাতিল
                </button>
                <p className="w-full text-sm text-muted" aria-live="polite">
                  {hasErrors ? "লাল চিহ্নিত ঘরগুলো ঠিক করুন।" : !changedCount ? "কোনো ঘর এখনো বদলানো হয়নি।" : !reasonOk ? `${changedCount}টি পরিবর্তন: সেভ করতে কারণ লিখুন।` : `${changedCount}টি পরিবর্তন সাথে সাথে চালু হবে।`}
                </p>
              </div>
              {data.updated_at && <p className="mt-2 text-xs text-muted">শেষ পরিবর্তন {formatDateTime(data.updated_at)}</p>}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Section title={savedDaily ? "এ মাসের মোট লাভ" : "মাসের লাভ বনাম লক্ষ্য"} description={savedDaily ? "সবুজ রেখা = এ মাসে এ পর্যন্ত মোট লাভ।" : "সবুজ রেখা = এ মাসে এ পর্যন্ত মোট লাভ। ধূসর রেখা = লক্ষ্যে পৌঁছাতে প্রতিদিন যেখানে থাকার কথা।"}>
            <div className="h-56 w-full">
              <ResponsiveContainer>
                <LineChart data={data.chart.map((row) => ({ date: row.date, cumulative: Number(row.cumulative_profit), pace: Number(row.pace_profit) }))}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(8)} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--color-muted)" }} />
                  <YAxis width={64} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--color-muted)" }} tickFormatter={(value: number) => formatCoinsShort(value)} />
                  <ReferenceLine y={0} stroke="var(--color-muted)" />
                  <Tooltip formatter={(value, name) => [`${formatCoins(Number(value))} কয়েন`, name === "cumulative" ? "মোট লাভ" : "লক্ষ্যের পথ"]} labelFormatter={(value) => `তারিখ ${value}`} contentStyle={{ borderRadius: 12, borderColor: "var(--color-line)" }} />
                  {!savedDaily && <Line type="monotone" dataKey="pace" stroke="var(--color-muted)" strokeDasharray="4 4" dot={false} strokeWidth={2} />}
                  <Line type="monotone" dataKey="cumulative" stroke="var(--color-ledger)" dot={false} strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section title="প্লেয়াররা কেমন আছে" description="শুধু আসল প্লেয়ার (বট বাদ)।">
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard label="লাভে আছে (৭ দিন)" value={share(players.last_7_days.ahead, players.last_7_days.players)} hint={`${players.last_7_days.players} জনের মধ্যে ${players.last_7_days.ahead} জন`} />
              <StatCard label="লাভে আছে (৩০ দিন)" value={share(players.last_30_days.ahead, players.last_30_days.players)} hint={`${players.last_30_days.players} জনের মধ্যে ${players.last_30_days.ahead} জন`} />
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-muted"><th className="py-1 text-left font-normal">তারিখ</th><th className="py-1 text-right font-normal">নতুন</th><th className="py-1 text-right font-normal">ফিরে এসেছে</th><th className="py-1 text-right font-normal">সেদিন লাভে</th></tr></thead>
                <tbody>
                  {players.daily.slice(-7).reverse().map((row) => (
                    <tr key={row.date} className="border-t border-line"><td className="py-1.5">{row.date}</td><td className="py-1.5 text-right font-medium">{row.new_players}</td><td className="py-1.5 text-right">{row.returning_players}</td><td className="py-1.5 text-right">{row.players ? `${row.ahead}/${row.players}` : "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      </div>

      <Section
        title="একজন প্লেয়ার এক রাউন্ডে সর্বোচ্চ কত জিততে পারে"
        description={data.config.use_round_cap ? "রাউন্ডের সর্বোচ্চ বেট × সবচেয়ে বেশি গুণের অপশন। রাউন্ডে সর্বোচ্চ পেআউট সীমা চালু আছে, তাই তার বেশি কেউ জিতবে না। দৈনিক লসের সীমাও কাজ করে।" : "রাউন্ডের সর্বোচ্চ বেট × সবচেয়ে বেশি গুণের অপশন। রাউন্ডে সর্বোচ্চ পেআউট সীমা বন্ধ, তাই কোনো নির্দিষ্ট সর্বোচ্চ জয় নেই। শুধু দিনের লস সীমা খাটে: কোনো জয়ে দিনের লস সীমা পার হলে সেই অপশন তখন জিততে পারে না।"}
      >
        <ResponsiveTable
          rows={limits.games}
          rowKey={(row) => row.game_code}
          columns={[
            { key: "game", header: "গেম", primary: true, cell: (row) => GAME_NAMES_BN[row.game_code] },
            { key: "bet", header: "রাউন্ডে সর্বোচ্চ বেট", align: "right", cell: (row) => <Coins value={row.max_round_bet} /> },
            { key: "win", header: "সর্বোচ্চ একক জয় (নিট)", align: "right", cell: (row) => <span className={cn(BigInt(row.worst_single_net_win) > BigInt(data.config.global_daily_loss_limit_coins) && "font-semibold text-loss")}><Coins value={row.worst_single_net_win} /></span> },
            { key: "cap", header: "রাউন্ডে সর্বোচ্চ পেআউট", align: "right", cell: (row) => (data.config.use_round_cap && BigInt(row.round_payout_cap) > 0n ? <Coins value={row.round_payout_cap} /> : "সীমা নেই") },
          ]}
        />
        {largestWorst > BigInt(data.config.global_daily_loss_limit_coins) && (
          <p className="mt-3 rounded-xl bg-coin-soft p-3 text-sm text-navy">
            লাল চিহ্নিত গেমে একটা জয়ই দৈনিক লস সীমার চেয়ে বড় হতে পারে। সিস্টেম সীমার বাইরে জয় হতে দেবে না, তবে তখন সেই অপশন জিততে পারবে না। জয় সব সময় সম্ভব রাখতে ওই গেমের “রাউন্ডে সর্বোচ্চ বেট” কমান।
          </p>
        )}
      </Section>
    </div>
  );
}
