"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { adminFieldErrors, notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatDateTime } from "@/lib/admin-format";
import { hasAdminPermission, isGameApprovalExempt } from "@/lib/admin-permissions";
import { BIG_WINS_OPTIONS_BN, FAIR_MODE_FIELDS, GAME_NAMES_BN, OUTCOME_MODE_OPTIONS_BN, PROFIT_FIELDS_BN, SOURCE_LABELS_BN, validateProfitSettings } from "@/lib/house-profit-labels";
import { cn } from "@/lib/utils";
import type { HouseProfitGameCode, HouseProfitSettings, SuggestedChange } from "@/types/admin";
import { FieldSuggestion } from "./outcome-plan/suggested-change";
import { RulePreview } from "./rule-preview";

/** The few settings most owners ever touch; everything else sits under “উন্নত সেটিং”. */
const SIMPLE: Array<keyof HouseProfitSettings> = ["outcome_mode", "target_player_rtp_pct", "max_daily_loss_coins", "target_house_profit_pct", "big_wins_mode"];
/** In fair mode only these show; the old engine's groups are hidden because they do nothing. */
const FAIR_SIMPLE: Array<keyof HouseProfitSettings> = ["outcome_mode", "target_player_rtp_pct", "max_daily_loss_coins"];
const FAIR_ADVANCED_GROUPS: Array<{ title: string; fields: Array<keyof HouseProfitSettings> }> = [
  { title: "লস থেকে সুরক্ষা", fields: ["round_payout_cap_pct_of_daily_loss", "big_wins_mode", "target_house_profit_pct"] },
];
const ADVANCED_GROUPS: Array<{ title: string; fields: Array<keyof HouseProfitSettings> }> = [
  { title: "লস থেকে সুরক্ষা", fields: ["round_payout_cap_pct_of_daily_loss"] },
  { title: "সাপ্তাহিক গ্যারান্টি", fields: ["weekly_guarantee_enabled", "min_weekly_profit_pct", "weekly_min_wagered_coins", "weekly_recovery_payout_cap_pct"] },
  { title: "হারছে এমন প্লেয়ারকে ধরে রাখা", fields: ["give_back_lost_pct", "give_back_window_days", "give_back_rtp_ceiling_pct"] },
  { title: "স্বয়ংক্রিয় সমন্বয়ের সীমা", fields: ["rtp_floor_pct", "rtp_ceiling_pct"] },
  { title: "বিশেষ নিয়ম", fields: ["anti_profit_exit_enabled"] },
];

export const invalidateHouseProfit = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all(["house-profit-config", "house-profit-history", "house-profit-approvals", "house-profit-overview", "house-outcome-plans"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

const NO_CHANGES: SuggestedChange[] = [];

/** With `changes` (from a plan reminder), only those fields are open and highlighted. */
export function SettingsForm({ game, changes = NO_CHANGES }: { game: HouseProfitGameCode; changes?: SuggestedChange[] }) {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const canManage = hasAdminPermission(identity.role, "house_profit.manage");
  const instant = isGameApprovalExempt(identity.role);
  const [form, setForm] = useState<HouseProfitSettings | null>(null);
  const [reason, setReason] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const plans = useQuery({ queryKey: ["house-outcome-plans"], queryFn: adminClient.outcomePlans.list, refetchInterval: 15_000 });
  const plannedGames = (plans.data?.games ?? [])
    .filter((item) => item.plan?.state === "running" && (game === "default" || item.game_code === game))
    .map((item) => item.game_code);
  const config = useQuery({ queryKey: ["house-profit-config", game], queryFn: () => adminClient.houseProfit.config(game) });

  // Reset the form whenever fresh server data arrives (adjust state during render).
  const [loadedFrom, setLoadedFrom] = useState<unknown>(null);
  if (config.data && config.data !== loadedFrom) {
    setLoadedFrom(config.data);
    setForm(config.data.config);
    setServerErrors({});
  }

  const fair = form?.outcome_mode === "fair";
  const focused = changes.map((change) => change.field as keyof HouseProfitSettings);
  const simple = fair ? FAIR_SIMPLE : SIMPLE;
  const advancedGroups = fair ? FAIR_ADVANCED_GROUPS : ADVANCED_GROUPS;
  const mainFields = focused.length ? focused : simple;
  const otherGroups = focused.length
    ? [{ title: "মূল সেটিং", fields: simple }, ...advancedGroups]
        .map((group) => ({ ...group, fields: group.fields.filter((key) => !focused.includes(key) && (!fair || FAIR_MODE_FIELDS.includes(key))) }))
        .filter((group) => group.fields.length > 0)
    : advancedGroups;

  const errors = useMemo(() => (form ? validateProfitSettings(form) : {}), [form]);
  const changed = useMemo(() => {
    if (!form || !config.data) return {} as Partial<HouseProfitSettings>;
    return Object.fromEntries(
      (Object.keys(form) as Array<keyof HouseProfitSettings>).filter((key) => String(form[key]) !== String(config.data!.config[key])).map((key) => [key, form[key]]),
    ) as Partial<HouseProfitSettings>;
  }, [form, config.data]);
  const changedCount = Object.keys(changed).length;
  const hasErrors = Object.keys(errors).length > 0;
  const reasonOk = reason.trim().length >= 3;
  const advancedErrors = otherGroups.some((group) => group.fields.some((key) => errors[key] || serverErrors[key]));

  const submit = useMutation({
    mutationFn: (payload: { config?: Partial<HouseProfitSettings>; reset_to_default?: boolean }) => adminClient.houseProfit.requestUpdate(game, { ...payload, reason: reason.trim() }),
    onSuccess: async (result) => {
      if (result.status === "applied") toast.success("নতুন নিয়ম চালু হয়েছে", { description: "পরের রাউন্ড থেকে কাজ করবে।" });
      else toast.success("অনুমোদনের জন্য পাঠানো হয়েছে", { description: "আরেকজন অ্যাডমিন অনুমোদন দিলে “ইতিহাস ও অনুমোদন” ট্যাব থেকে চালু করুন।" });
      setReason("");
      await invalidateHouseProfit(queryClient);
    },
    onError: (error) => {
      setServerErrors(adminFieldErrors(error));
      if (Object.keys(adminFieldErrors(error)).some((key) => !mainFields.includes(key as keyof HouseProfitSettings))) setAdvancedOpen(true);
      notifyAdminError(error, "সেভ হয়নি");
    },
  });

  const set = <K extends keyof HouseProfitSettings>(key: K, value: HouseProfitSettings[K]) =>
    setForm((current) => {
      if (!current) return current;
      const next = { ...current, [key]: value };
      // House % and player % always add up to 100.
      if (key === "target_house_profit_pct" && typeof value === "number" && Number.isFinite(value)) next.target_player_rtp_pct = Number((100 - value).toFixed(2));
      if (key === "target_player_rtp_pct" && typeof value === "number" && Number.isFinite(value)) next.target_house_profit_pct = Number((100 - value).toFixed(2));
      return next;
    });

  if (config.isError) return <AdminErrorAlert error={config.error} onRetry={() => void config.refetch()} compact />;
  if (!config.data || !form) return <SkeletonBlock className="h-96 w-full" />;

  const field = (key: keyof HouseProfitSettings) => {
    const meta = PROFIT_FIELDS_BN[key];
    const value = form[key];
    const error = errors[key] ?? serverErrors[key];
    const id = `hp-${key}`;
    const isChanged = key in changed;
    const suggestion = changes.find((change) => change.field === key);
    return (
      <div key={key} className={cn("rounded-xl border p-4", error ? "border-loss/50 bg-loss-soft/40" : isChanged ? "border-coin/50 bg-coin-soft/50" : "border-line", suggestion && "border-coin ring-2 ring-coin/40")}>
        <div className="flex items-start justify-between gap-3">
          <label htmlFor={id} className="font-semibold leading-snug">
            {meta.label}
            {meta.unit && <span className="ml-1 font-normal text-muted">({meta.unit})</span>}
          </label>
          {typeof value === "boolean" && <Switch id={id} checked={value} disabled={!canManage} onCheckedChange={(checked) => set(key, checked as never)} />}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted">{meta.help}</p>
        {key === "big_wins_mode" || key === "outcome_mode" ? (
          <div className="mt-3">
            <AdminSelect
              label={meta.label}
              value={String(value)}
              disabled={!canManage}
              onValueChange={(next) => set(key, next as never)}
              options={(key === "outcome_mode" ? OUTCOME_MODE_OPTIONS_BN : BIG_WINS_OPTIONS_BN).map((item) => ({ value: item.value, label: item.label }))}
            />
          </div>
        ) : typeof value === "boolean" ? null : (
          <div className="mt-3">
            <Input
              id={id}
              inputMode={typeof value === "string" ? "numeric" : "decimal"}
              type={typeof value === "string" ? "text" : "number"}
              min={meta.min}
              max={meta.max}
              step={meta.step}
              disabled={!canManage}
              value={typeof value === "string" ? value : Number.isFinite(value) ? value : ""}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => set(key, (typeof value === "string" ? event.target.value.replace(/[^\d]/g, "") : event.target.value === "" ? Number.NaN : Number(event.target.value)) as never)}
              className="h-11 text-base"
            />
            {typeof value === "string" && !error && <p className="mt-1 text-sm text-muted">= {formatCoins(value)} কয়েন</p>}
          </div>
        )}
        {suggestion && <FieldSuggestion change={suggestion} value={value} saved={config.data?.config[key]} disabled={!canManage} onApply={(next) => set(key, next as never)} />}
        {key === "anti_profit_exit_enabled" && value === true && (
          <p className="mt-2 rounded-lg bg-coin-soft p-2 text-sm text-navy">সতর্কতা: প্লেয়ারকে না জানিয়ে তার জয় আটকানো অনেক দেশে আইনত ঝুঁকিপূর্ণ। আপনার এলাকার নিয়ম জেনে তবেই চালু রাখুন।</p>
        )}
        {error && <p id={`${id}-error`} className="mt-2 text-sm font-medium text-loss">{error}</p>}
      </div>
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={cn("rounded-full px-2.5 py-0.5 font-medium", config.data.source === "game" ? "bg-navy text-white" : "bg-paper text-navy")}>{SOURCE_LABELS_BN[config.data.source].label}</span>
          <span className="text-muted">{SOURCE_LABELS_BN[config.data.source].hint}</span>
          {config.data.updated_at && <span className="text-muted">শেষ পরিবর্তন {formatDateTime(config.data.updated_at)}</span>}
        </div>
        {fair && (
          <p className="rounded-xl bg-paper p-3 text-sm text-navy">
            ন্যায্য মোড: প্রতিটি রাউন্ড গেমের নিজস্ব odds-এ হয়, একসাথে যতজনই খেলুক সবাই সমান সুযোগ পায়। দিনের শেষে প্লেয়ারদের মোট ফেরত “প্লেয়ারকে ফেরতের লক্ষ্য”-এর কাছাকাছি থাকে, আর কোম্পানির লস কখনো “দৈনিক সর্বোচ্চ লস” ছাড়ায় না। সীমার কাছে পৌঁছালে শুধু বড় জয়গুলো বন্ধ হয়, ছোট জয় চলতে থাকে। পুরনো নিয়মের (কুলিং, জ্যাকপট লক, লাভে থাকা প্লেয়ার আটকানো, সাপ্তাহিক গ্যারান্টি) কোনোটাই এই মোডে কাজ করে না।
          </p>
        )}
        {plannedGames.length > 0 && (
          <p className="rounded-xl bg-coin-soft p-3 text-sm text-navy">
            {plannedGames.map((code) => GAME_NAMES_BN[code]).join(", ")}: লাভ/লস প্ল্যান চলছে। তাই এখানকার লাভের লক্ষ্য, সাপ্তাহিক গ্যারান্টি, ফেরতের সীমা, হারানো প্লেয়ারকে ফেরত ও জয় আটকানোর নিয়ম প্ল্যান শেষ না হওয়া পর্যন্ত কাজ করবে না। দৈনিক লস সীমা, রাউন্ডে সর্বোচ্চ পেআউট ও বড় জয়ের মোড এখনো কাজ করছে।
          </p>
        )}
        {!canManage && <p className="rounded-xl bg-paper p-3 text-sm">আপনার ভূমিকায় এই নিয়ম শুধু দেখা যাবে। বদলাতে সুপার অ্যাডমিনকে বলুন।</p>}

        <div className="grid gap-4 md:grid-cols-2">{mainFields.map(field)}</div>

        <div className="rounded-xl border border-line">
          <button
            type="button"
            aria-expanded={advancedOpen || advancedErrors}
            onClick={() => setAdvancedOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span>
              <span className="block font-semibold">{focused.length ? "অন্য সেটিংস" : "উন্নত সেটিং"}</span>
              <span className="block text-sm text-muted">{focused.length ? "এই রিমাইন্ডারের জন্য এগুলো বদলাতে হবে না।" : fair ? "এক রাউন্ডে সর্বোচ্চ পেআউট আর বড় জয়ের মোড। সাধারণত বদলানোর দরকার হয় না।" : "সাপ্তাহিক গ্যারান্টি, হারানো প্লেয়ারকে ফেরত আর স্বয়ংক্রিয় সমন্বয়ের সীমা। সাধারণত বদলানোর দরকার হয় না।"}</span>
            </span>
            <ChevronDown className={cn("size-5 shrink-0 transition-transform", (advancedOpen || advancedErrors) && "rotate-180")} />
          </button>
          {(advancedOpen || advancedErrors) && (
            <div className="space-y-5 border-t border-line p-4">
              {otherGroups.map((group) => (
                <fieldset key={group.title}>
                  <legend className="mb-2 font-semibold">{group.title}</legend>
                  <div className="grid gap-4 md:grid-cols-2">{group.fields.map(field)}</div>
                </fieldset>
              ))}
            </div>
          )}
        </div>

        {canManage && (
          // Floating over a short, focused form would hide the field it is about.
          <div className={cn("rounded-2xl border border-line bg-white p-4", !focused.length && "lg:sticky lg:bottom-4 lg:z-10 lg:shadow-[0_-8px_24px_rgba(19,35,58,0.06)]")}>
            <label htmlFor="hp-reason" className="font-semibold">কেন বদলাচ্ছেন?</label>
            <Textarea id="hp-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={2} className="mt-2 text-base" placeholder="যেমন: গত সপ্তাহে লস বেশি হয়েছে, তাই দৈনিক সীমা কমানো হচ্ছে" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!changedCount || hasErrors || !reasonOk || submit.isPending}
                onClick={() => submit.mutate({ config: changed })}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 font-medium text-white disabled:opacity-40"
              >
                {submit.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {instant ? "সেভ করে চালু করুন" : "অনুমোদনের জন্য পাঠান"}
              </button>
              <button type="button" disabled={!changedCount} onClick={() => setForm(config.data!.config)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 disabled:opacity-40">
                <RotateCcw className="size-4" /> বদল বাতিল
              </button>
              {game !== "default" && config.data.source === "game" && (
                <button type="button" disabled={!reasonOk || submit.isPending} onClick={() => submit.mutate({ reset_to_default: true })} className="h-11 rounded-xl border border-line px-4 disabled:opacity-40">
                  ডিফল্টে ফেরান
                </button>
              )}
              <p className="w-full text-sm text-muted" aria-live="polite">
                {hasErrors
                  ? "লাল চিহ্নিত ঘরগুলো ঠিক করুন।"
                  : !changedCount
                    ? "কোনো ঘর এখনো বদলানো হয়নি।"
                    : !reasonOk
                      ? `${changedCount}টি পরিবর্তন — পাঠাতে কারণ লিখুন (কমপক্ষে 3 অক্ষর)।`
                      : instant
                        ? `${changedCount}টি পরিবর্তন সাথে সাথে চালু হবে।`
                        : `${changedCount}টি পরিবর্তন আরেকজন অ্যাডমিনের অনুমোদনের পর চালু হবে।`}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <RulePreview current={config.data.config} draft={form} />
      </div>
    </div>
  );
}
