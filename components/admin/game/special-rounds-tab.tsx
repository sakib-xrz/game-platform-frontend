"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RotateCcw, Send, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { ProfitLoss, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatDateTime } from "@/lib/admin-format";
import { permissionsFor } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import { SpecialRoundsGlobalSwitch } from "@/components/admin/special-rounds/special-rounds-global-switch";
import type { SpecialRoundGame, SpecialRoundTypeInput, SpecialRoundTypeStatus } from "@/types/admin";

const bnDigits = (value: string) => value.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]!);
const pct = (value: number, digits = 3) => `${bnDigits(value.toFixed(digits))}%`;
const sameInput = (left: SpecialRoundTypeInput[], right: SpecialRoundTypeInput[]) =>
  JSON.stringify(left.map((item) => ({ ...item, option_codes: [...item.option_codes].sort() }))) ===
  JSON.stringify(right.map((item) => ({ ...item, option_codes: [...item.option_codes].sort() })));

/** Per-game special round settings: average per day, winning groups, today's status and history. */
export function SpecialRoundsTab({ game }: { game: SpecialRoundGame }) {
  const identity = useAdminIdentity();
  const can = permissionsFor(identity.role);
  const canManage = can["house_profit.manage"];
  const isSuper = identity.role === "super_admin" || identity.role === "dev_super_admin";
  const queryClient = useQueryClient();

  const overview = useQuery({ queryKey: ["special-rounds", game], queryFn: () => adminClient.specialRounds.overview(game), refetchInterval: 30_000 });
  const history = useQuery({ queryKey: ["special-rounds", game, "history"], queryFn: () => adminClient.specialRounds.history(game) });

  const saved = useMemo<SpecialRoundTypeInput[] | null>(
    () => overview.data?.types.map((item) => ({ special_type: item.special_type, expected_per_day: item.expected_per_day, option_codes: [...item.option_codes] })) ?? null,
    [overview.data],
  );
  const [draft, setDraft] = useState<SpecialRoundTypeInput[] | null>(null);
  const form = draft ?? saved;
  const changed = Boolean(form && saved && !sameInput(form, saved));
  const [reason, setReason] = useState("");
  const [triggerReason, setTriggerReason] = useState("");
  // Real-player limit: its own small form, saved with the current (unchanged) type settings.
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const [limitReason, setLimitReason] = useState("");
  const [capDraft, setCapDraft] = useState<string | null>(null);

  // Effect of the edited settings, before saving (server-computed, saves nothing).
  const [debounced, setDebounced] = useState<SpecialRoundTypeInput[] | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(changed ? form : null), 350);
    return () => window.clearTimeout(timer);
  }, [changed, form]);
  const preview = useQuery({
    queryKey: ["special-rounds", game, "preview", debounced],
    queryFn: () => adminClient.specialRounds.preview(game, debounced!),
    enabled: Boolean(debounced) && canManage,
  });

  const save = useMutation({
    mutationFn: () => adminClient.specialRounds.update(game, { types: form!, reason: reason.trim() }),
    onSuccess: async () => {
      toast.success("সেভ হয়েছে", { description: "পরের রাউন্ড থেকে নতুন সেটিং কাজ করবে। আগের রাউন্ডের ফলাফল বদলাবে না।" });
      setReason("");
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["special-rounds", game] });
    },
    onError: (error) => notifyAdminError(error, "সেভ হয়নি"),
  });

  const saveLimit = useMutation({
    mutationFn: (values: { max_real_players: number; max_specials_per_day: number }) =>
      adminClient.specialRounds.update(game, { types: saved!, ...values, reason: limitReason.trim() }),
    onSuccess: async () => {
      toast.success("সেভ হয়েছে", { description: "পরের রাউন্ড থেকে নতুন সীমা কাজ করবে।" });
      setLimitReason("");
      setLimitDraft(null);
      setCapDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["special-rounds", game] });
    },
    onError: (error) => notifyAdminError(error, "সেভ হয়নি"),
  });

  const trigger = useMutation({
    mutationFn: (special_type: string) => adminClient.specialRounds.trigger(game, { special_type, reason: triggerReason.trim() }),
    onSuccess: async (_data, special_type) => {
      toast.success("পরের রাউন্ড স্পেশাল হবে", { description: `${special_type} — শুধু টেস্টের জন্য, অডিট লগে লেখা হয়েছে।` });
      setTriggerReason("");
      await queryClient.invalidateQueries({ queryKey: ["special-rounds", game] });
    },
    onError: (error) => notifyAdminError(error, "চালু করা যায়নি"),
  });

  if (overview.isError) return <AdminErrorAlert error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!overview.data || !form) return <SkeletonBlock className="h-[32rem] w-full" />;
  const data = overview.data;
  const max = data.limits.max_expected_per_day;
  const previewByType = new Map((preview.data?.after ?? []).map((item) => [item.special_type, item]));

  const setType = (special_type: string, patch: Partial<SpecialRoundTypeInput>) =>
    setDraft((form ?? []).map((item) => (item.special_type === special_type ? { ...item, ...patch } : item)));

  const localError = (item: SpecialRoundTypeInput): string | null => {
    const value = item.expected_per_day;
    if (!Number.isFinite(value) || value < 0) return "০ বা তার বেশি দিন";
    if (value > max) return `সর্বোচ্চ ${bnDigits(String(max))}`;
    if (Math.abs(Math.round(value * 100) / 100 - value) > 1e-9) return "দশমিকের পরে সর্বোচ্চ ২ ঘর";
    if (value > 0 && item.option_codes.length === 0) return "গ্রুপে অন্তত একটি অপশন রাখুন, অথবা ০ দিন";
    return null;
  };
  const savedLimit = data.player_limit?.max_real_players ?? 3;
  const limitMax = data.limits.max_real_players_limit ?? 100;
  const limitText = limitDraft ?? String(savedLimit);
  const limitValue = limitText.trim() === "" ? Number.NaN : Number(limitText);
  const limitError = !Number.isInteger(limitValue) || limitValue < 0 || limitValue > limitMax ? `০ থেকে ${bnDigits(String(limitMax))} এর মধ্যে একটি পূর্ণ সংখ্যা দিন` : null;
  const savedCap = data.player_limit?.max_specials_per_day ?? 2;
  const capMax = data.limits.max_specials_per_day_limit ?? 48;
  const capText = capDraft ?? String(savedCap);
  const capValue = capText.trim() === "" ? Number.NaN : Number(capText);
  const capError = !Number.isInteger(capValue) || capValue < 0 || capValue > capMax ? `০ থেকে ${bnDigits(String(capMax))} এর মধ্যে একটি পূর্ণ সংখ্যা দিন` : null;
  const firedToday = data.fired_today_total ?? data.types.reduce((sum, item) => sum + item.fired_today, 0);
  const limitChanged = !limitError && !capError && (limitValue !== savedLimit || capValue !== savedCap);
  const limitReasonOk = limitReason.trim().length >= 3;

  const hasErrors = form.some((item) => localError(item)) || (preview.data ? !preview.data.valid : false);
  const reasonOk = reason.trim().length >= 3;

  const typeCard = (status: SpecialRoundTypeStatus) => {
    const item = form.find((entry) => entry.special_type === status.special_type)!;
    const live = previewByType.get(status.special_type) ?? (changed ? null : status);
    const perRound = Number.isFinite(item.expected_per_day) && item.expected_per_day > 0 ? (item.expected_per_day / data.rounds_per_day) * 100 : 0;
    const error = localError(item);
    const id = `sr-${game}-${status.special_type}`;
    const codes = new Set(item.option_codes);
    return (
      <div key={status.special_type} className={cn("rounded-2xl border bg-white p-4", error ? "border-loss/50" : item.expected_per_day !== status.expected_per_day || !sameInput([item], [{ special_type: status.special_type, expected_per_day: item.expected_per_day, option_codes: status.option_codes }]) ? "border-coin/60" : "border-line")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-semibold">
            {status.label_bn} <span className="text-sm font-normal text-muted">({status.label} · {status.side === "left" ? "বাম কোণ" : "ডান কোণ"})</span>
          </h3>
          {status.is_default && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">ডিফল্ট সেটিং</span>}
        </div>

        <label htmlFor={id} className="mt-3 block font-medium">
          দিনে গড়ে কতবার <span className="font-normal text-muted">(গড় হিসাব, নিশ্চিত সংখ্যা নয় · ০ = বন্ধ)</span>
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            max={max}
            step={0.5}
            disabled={!canManage}
            value={Number.isFinite(item.expected_per_day) ? String(item.expected_per_day) : ""}
            aria-invalid={Boolean(error)}
            onChange={(event) => setType(status.special_type, { expected_per_day: event.target.value === "" ? Number.NaN : Number(event.target.value) })}
            className="h-11 w-32 text-base"
          />
          <p className="text-sm">
            প্রতি রাউন্ডে সম্ভাবনা <b>{pct(perRound)}</b>
            {perRound > 0 && <span className="text-muted"> · গড়ে প্রতি ~{bnDigits(Math.round(100 / perRound).toLocaleString("en-US"))} রাউন্ডে ১ বার</span>}
          </p>
        </div>
        {error && <p className="mt-2 text-sm font-medium text-loss">{error}</p>}

        <fieldset className="mt-4">
          <legend className="font-medium">যেসব অপশনে বেট থাকলে জিতবে (গ্রুপ)</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {data.options.map((option) => {
              const added = live?.group.find((entry) => entry.code === option.code);
              return (
                <label key={option.code} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", codes.has(option.code) ? "border-ledger/50 bg-ledger-soft/40" : "border-line")}>
                  <input
                    type="checkbox"
                    className="size-4"
                    disabled={!canManage}
                    checked={codes.has(option.code)}
                    onChange={(event) =>
                      setType(status.special_type, {
                        option_codes: event.target.checked ? [...item.option_codes, option.code] : item.option_codes.filter((code) => code !== option.code),
                      })
                    }
                  />
                  <span className="flex-1">{option.name} <span className="text-muted">{option.multiplier}</span></span>
                  {added && (
                    <span className={cn("text-xs", added.warning ? "font-semibold text-loss" : "text-muted")} title="এই অপশনে বেট করলে স্পেশালের কারণে গড়ে বেটের যত % বেশি ফেরত আসে">
                      +{pct(added.added_rtp_pct, 2)} RTP
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">গ্রুপ বদলালে শুধু পরের স্পেশাল রাউন্ড থেকে কাজ করবে; আগের ফলাফল বদলায় না। প্রতিটি জেতা বেট তার নিজের অপশনের গুণে পেআউট পায়।</p>
        </fieldset>

        {live?.warning && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-coin-soft/60 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coin" />
            কিছু অপশনে স্পেশালের কারণে প্লেয়ারের ফেরত {pct(data.limits.rtp_warning_pct, 0)}-এর বেশি বাড়ছে (সর্বোচ্চ +{pct(live.max_added_rtp_pct, 2)})। লাভ-লস নিয়ন্ত্রণ স্পেশাল রাউন্ড পুষিয়ে নেয় না, তাই এই অংশ সরাসরি কোম্পানির খরচ।
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-xl bg-paper p-2"><span className="block text-muted">আজ হয়েছে</span><b>{bnDigits(String(status.fired_today))} বার</b></div>
          <div className="rounded-xl bg-paper p-2"><span className="block text-muted">গতকাল হয়েছে</span><b>{bnDigits(String(status.fired_yesterday))} বার</b></div>
          <div className="rounded-xl bg-paper p-2"><span className="block text-muted">আজ পেআউট</span><b>{formatCoins(status.money_today.paid_out)}</b></div>
          <div className="rounded-xl bg-paper p-2"><span className="block text-muted">আজ কোম্পানির লাভ</span><ProfitLoss value={status.money_today.house_profit} /></div>
        </div>
        {status.fired_today_rounds.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            আজকের স্পেশাল রাউন্ড: {status.fired_today_rounds.map((row) => `#${row.round_number}${row.manual ? " (টেস্ট)" : ""}`).join(", ")}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <SpecialRoundsGlobalSwitch compact />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="দিনে গড়ে রাউন্ড" value={bnDigits(Math.round(data.rounds_per_day).toLocaleString("en-US"))} hint={data.cycle_source === "observed" ? `সাম্প্রতিক রাউন্ডের আসল সময় থেকে (প্রতি রাউন্ড ~${bnDigits((data.cycle_ms / 1000).toFixed(1))} সেকেন্ড)` : "সেটিংয়ের সময় থেকে (ইতিহাস কম)"} />
        <StatCard label="কীভাবে কাজ করে" value={<span className="text-base font-medium">প্রতিটি রাউন্ড আলাদা ড্র</span>} hint="আগে থেকে কোনো রাউন্ড ঠিক করা থাকে না; কোনো দিন ০ বার, কোনো দিন ২-৩ বার হতে পারে।" />
        <StatCard label="বদল কখন কাজ করে" value={<span className="text-base font-medium">পরের রাউন্ড থেকে</span>} hint="বেশি আসল প্লেয়ারের রাউন্ডে স্পেশাল হয় না (নিচের সীমা)। লাভ-লস নিয়ন্ত্রণ স্পেশাল পুষিয়ে নেয় না; রিপোর্টে আলাদা দেখায়।" />
      </div>

      <div className="rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5" /> স্পেশালের সীমা</h3>
          {data.player_limit?.is_default !== false && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">ডিফল্ট সেটিং</span>}
        </div>
        <p className="mt-1 text-sm text-muted">
          একটি রাউন্ডে এই সংখ্যার বেশি আসল প্লেয়ার (বট বাদে) বেট করলে সেই রাউন্ডে স্পেশাল হবে না, সাধারণ রাউন্ড হবে। বেট বন্ধ হওয়ার পর গোনা হয়। ০ দিলে শুধু আসল প্লেয়ার ছাড়া রাউন্ডে স্পেশাল হবে।
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label htmlFor={`sr-limit-${game}`} className="font-medium">সর্বোচ্চ আসল প্লেয়ার</label>
          <Input
            id={`sr-limit-${game}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={limitMax}
            step={1}
            disabled={!canManage}
            value={limitText}
            aria-invalid={Boolean(limitError)}
            onChange={(event) => setLimitDraft(event.target.value)}
            className="h-11 w-28 text-base"
          />
          <p className="text-sm">
            এখন চালু: <b>{bnDigits(String(savedLimit))} জন</b> পর্যন্ত থাকলে স্পেশাল হতে পারে
            {Number.isInteger(limitValue) && !limitError && <span className="text-muted"> · {bnDigits(String(limitValue + 1))} জন বা বেশি হলে হবে না</span>}
          </p>
        </div>
        {limitError && <p className="mt-2 text-sm font-medium text-loss">{limitError}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor={`sr-cap-${game}`} className="font-medium">দিনে সর্বোচ্চ স্পেশাল (সব ধরন মিলিয়ে)</label>
          <Input
            id={`sr-cap-${game}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={capMax}
            step={1}
            disabled={!canManage}
            value={capText}
            aria-invalid={Boolean(capError)}
            onChange={(event) => setCapDraft(event.target.value)}
            className="h-11 w-28 text-base"
          />
          <p className="text-sm">
            এখন চালু: দিনে <b>{bnDigits(String(savedCap))} বার</b>-এর বেশি কখনো না · আজ হয়েছে <b>{bnDigits(String(firedToday))} বার</b>
            {firedToday >= savedCap && <span className="text-muted"> (আজ আর হবে না)</span>}
          </p>
        </div>
        {capError && <p className="mt-2 text-sm font-medium text-loss">{capError}</p>}
        <p className="mt-1 text-xs text-muted">এটা কড়া সীমা: &quot;দিনে গড়ে কতবার&quot; গড় হিসাব, কিন্তু এই সংখ্যা পূর্ণ হলে সেদিন (বাংলাদেশ সময় রাত ১২টা পর্যন্ত) আর কোনো স্পেশাল হবে না। ০ = স্পেশাল বন্ধ।</p>
        <p className="mt-2 text-xs text-muted">বেশি প্লেয়ারের রাউন্ডে স্পেশাল না হওয়ায় দিনে মোট স্পেশাল উপরের &quot;দিনে গড়ে কতবার&quot;-এর চেয়ে কম হতে পারে।</p>
        {canManage && limitChanged && (
          <div className="mt-3 space-y-2">
            <Textarea value={limitReason} onChange={(event) => setLimitReason(event.target.value)} rows={2} className="text-base" placeholder="কেন বদলাচ্ছেন? যেমন: বেশি প্লেয়ার থাকলে স্পেশাল বন্ধ" />
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!limitReasonOk || saveLimit.isPending || changed} onClick={() => saveLimit.mutate({ max_real_players: limitValue, max_specials_per_day: capValue })} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 font-medium text-white disabled:opacity-40">
                {saveLimit.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} সীমা সেভ করুন
              </button>
              <button type="button" onClick={() => { setLimitDraft(null); setCapDraft(null); }} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4">
                <RotateCcw className="size-4" /> বাতিল
              </button>
            </div>
            {changed && <p className="text-sm text-muted">নিচের স্পেশাল সেটিংয়ে না-সেভ করা বদল আছে; আগে সেটা সেভ বা বাতিল করুন।</p>}
          </div>
        )}
      </div>

      {!canManage && <p className="rounded-xl bg-paper p-3 text-sm">শুধু সুপার অ্যাডমিন বা গেম অপারেটর এই সেটিং বদলাতে পারেন। আপনি শুধু দেখতে পারবেন।</p>}

      <div className="grid gap-4 xl:grid-cols-2">{data.types.map(typeCard)}</div>

      {canManage && (
        <div className="rounded-2xl border border-line bg-white p-4">
          {changed && preview.data && (
            <div className="mb-3 rounded-xl bg-paper p-3 text-sm">
              <b>সেভ করলে যা হবে:</b>
              <ul className="mt-1 list-disc pl-5">
                {preview.data.after.map((after) => {
                  const before = preview.data!.before.find((item) => item.special_type === after.special_type);
                  return (
                    <li key={after.special_type}>
                      {after.label_bn}: দিনে গড়ে {bnDigits(String(before?.expected_per_day ?? 0))} → {bnDigits(String(after.expected_per_day))} বার, প্রতি রাউন্ডে {pct(before?.per_round_pct ?? 0)} → {pct(after.per_round_pct)}, গ্রুপে {bnDigits(String(after.group.length))}টি অপশন
                    </li>
                  );
                })}
                <li>পরের রাউন্ড থেকে চালু হবে; আজ যা হয়েছে তা থাকবে।</li>
                {preview.data.notes.map((note) => <li key={note}>{note}</li>)}
              </ul>
              {preview.data.errors.map((error) => <p key={error} className="mt-1 font-medium text-loss">{error}</p>)}
            </div>
          )}
          <label htmlFor={`sr-reason-${game}`} className="font-semibold">কেন বদলাচ্ছেন?</label>
          <Textarea id={`sr-reason-${game}`} value={reason} onChange={(event) => setReason(event.target.value)} rows={2} className="mt-2 text-base" placeholder="যেমন: পিৎজা দিনে গড়ে ২ বার করা হলো" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" disabled={!changed || hasErrors || !reasonOk || save.isPending} onClick={() => save.mutate()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 font-medium text-white disabled:opacity-40">
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} সেভ করে চালু করুন
            </button>
            <button type="button" disabled={!changed} onClick={() => setDraft(null)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 disabled:opacity-40">
              <RotateCcw className="size-4" /> বদল বাতিল
            </button>
            <p className="w-full text-sm text-muted" aria-live="polite">
              {hasErrors ? "লাল চিহ্নিত ঘরগুলো ঠিক করুন।" : !changed ? "কোনো ঘর এখনো বদলানো হয়নি।" : !reasonOk ? "সেভ করতে কারণ লিখুন।" : "সেভ করলে পরের রাউন্ড থেকে কাজ করবে।"}
            </p>
          </div>
        </div>
      )}

      <Section title="টেস্টের জন্য: পরের রাউন্ড স্পেশাল" description="শুধু ডেমো/স্টেজিং সার্ভারে, শুধু সুপার অ্যাডমিন। প্রতিটি ব্যবহার অডিট লগে থাকে।">
        {!data.manual_trigger_enabled ? (
          <p className="text-sm text-muted">এই সার্ভারে (প্রোডাকশন) হাতে স্পেশাল চালু করা বন্ধ, তাই আসল খেলায় কেউ ফল ঠিক করে দিতে পারে না। টেস্ট করতে প্লেয়ার ডেমো (/demo) ব্যবহার করুন।</p>
        ) : !isSuper ? (
          <p className="text-sm text-muted">শুধু সুপার অ্যাডমিন এটি ব্যবহার করতে পারেন।</p>
        ) : (
          <div className="space-y-2">
            <Input value={triggerReason} onChange={(event) => setTriggerReason(event.target.value)} placeholder="কারণ (যেমন: QA টেস্ট)" className="h-10 max-w-md" />
            <div className="flex flex-wrap gap-2">
              {data.types.map((item) => (
                <button key={item.special_type} type="button" disabled={triggerReason.trim().length < 3 || trigger.isPending} onClick={() => trigger.mutate(item.special_type)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 font-medium disabled:opacity-40">
                  <Sparkles className="size-4" /> পরের রাউন্ড = {item.label_bn}
                </button>
              ))}
            </div>
            {data.pending_manual_triggers.length > 0 && (
              <p className="text-sm">অপেক্ষায়: {data.pending_manual_triggers.map((item) => item.special_type).join(", ")}</p>
            )}
          </div>
        )}
      </Section>

      <Section title="পরিবর্তনের ইতিহাস" description="কে, কখন, আগে কী ছিল আর পরে কী হলো।">
        {history.data?.length ? (
          <ul className="space-y-2 text-sm">
            {history.data.map((entry) => {
              const types = (entry.new_values?.types as SpecialRoundTypeInput[] | undefined) ?? [];
              const oldTypes = (entry.old_values?.types as SpecialRoundTypeInput[] | undefined) ?? [];
              return (
                <li key={entry.id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <b>{entry.action === "special_round.manual_trigger" ? `টেস্ট: পরের রাউন্ড ${String(entry.new_values?.special_type ?? "")}` : "সেটিং বদল"}</b>
                    <span className="text-muted">{formatDateTime(entry.created_at)} · {entry.admin_user?.display_name || entry.admin_user?.email || "—"}</span>
                  </div>
                  {types.map((item) => {
                    const old = oldTypes.find((entryOld) => entryOld.special_type === item.special_type);
                    return (
                      <p key={item.special_type} className="mt-1">
                        {item.special_type}: {bnDigits(String(old?.expected_per_day ?? "—"))} → {bnDigits(String(item.expected_per_day))} বার/দিন; গ্রুপ {(old?.option_codes ?? []).join(", ") || "—"} → {item.option_codes.join(", ") || "—"}
                      </p>
                    );
                  })}
                  {typeof entry.new_values?.max_real_players === "number" && entry.old_values?.max_real_players !== entry.new_values.max_real_players && (
                    <p className="mt-1">আসল প্লেয়ারের সীমা: {bnDigits(String(entry.old_values?.max_real_players ?? "—"))} → {bnDigits(String(entry.new_values.max_real_players))} জন</p>
                  )}
                  {typeof entry.new_values?.max_specials_per_day === "number" && entry.old_values?.max_specials_per_day !== entry.new_values.max_specials_per_day && (
                    <p className="mt-1">দিনে সর্বোচ্চ স্পেশাল: {bnDigits(String(entry.old_values?.max_specials_per_day ?? "—"))} → {bnDigits(String(entry.new_values.max_specials_per_day))} বার</p>
                  )}
                  {typeof entry.new_values?.reason === "string" && <p className="mt-1 text-muted">কারণ: {entry.new_values.reason}</p>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">এখনো কোনো পরিবর্তন হয়নি (ডিফল্ট সেটিং চলছে)।</p>
        )}
      </Section>
    </div>
  );
}
