"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Play, SearchCheck, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { AdminErrorAlert, AdminSelect, ConfirmDialog } from "@/components/admin/admin-ui";
import { Section, SkeletonBlock } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatDateTime } from "@/lib/admin-format";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { buildPlanRequest, explainPlan, PLAN_DURATIONS, PLAN_GAMES, PLAN_PCT_LIMITS, planBudgets, sumCoins, UNTIL_STOPPED, validatePlanForm, type PlanForm as FormState } from "@/lib/outcome-plan";
import { cn } from "@/lib/utils";
import type { OutcomePlanDirection, OutcomePlanRequest, PlayableGameCode } from "@/types/admin";
import { ReminderList } from "./reminders";

const EMPTY: FormState = { games: [], direction: "profit", pct: "10", duration: UNTIL_STOPPED, total: "", custom: null };
const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 15);

const DIRECTIONS: Array<{ value: OutcomePlanDirection; label: string; hint: string; icon: typeof TrendingUp }> = [
  { value: "profit", label: "কোম্পানি লাভে থাকবে", hint: "0% থেকে 90%", icon: TrendingUp },
  { value: "loss", label: "কোম্পানি লসে থাকবে", hint: "1% থেকে 30%, বাজেট ও শেষ সময় লাগবে", icon: TrendingDown },
];

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} className="mt-1 text-sm font-medium text-loss">{message}</p> : null;
}

/** New plan: fill in → check (reminders) → confirm → start. */
export function NewPlanForm() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [reason, setReason] = useState("");
  const [typedBudget, setTypedBudget] = useState("");
  const [checked, setChecked] = useState<OutcomePlanRequest | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const errors = validatePlanForm(form);
  const valid = Object.keys(errors).length === 0;
  const request = valid ? buildPlanRequest(form) : null;
  // Any edit after checking means the plan has to be checked again.
  const isChecked = request !== null && checked !== null && JSON.stringify(request) === JSON.stringify(checked);
  const shown = showErrors ? errors : {};

  const preview = useQuery({
    queryKey: ["house-outcome-preview", checked],
    queryFn: () => adminClient.outcomePlans.preview(checked!),
    enabled: isChecked,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const result = isChecked && !preview.isError ? preview.data : undefined;

  const start = useMutation({
    mutationFn: () => {
      if (!checked || !result) throw new Error("Plan is not checked");
      return adminClient.outcomePlans.start({
        ...checked,
        fingerprint: result.fingerprint,
        reason: reason.trim(),
        confirm_total_budget: checked.direction === "loss" ? typedBudget : null,
      });
    },
    onSuccess: async (list) => {
      queryClient.setQueryData(["house-outcome-plans"], list);
      const waiting = list.games.some((game) => game.plan?.state === "scheduled");
      toast.success(waiting ? "প্ল্যান সেভ হয়েছে" : "প্ল্যান চালু হয়েছে", {
        description: waiting ? `${formatDateTime(list.first_start)} থেকে শুরু হওয়া রাউন্ডে কাজ করবে।` : "এরপর শুরু হওয়া রাউন্ড থেকে কাজ করবে।",
      });
      setForm(EMPTY);
      setReason("");
      setTypedBudget("");
      setChecked(null);
      setShowErrors(false);
      await queryClient.invalidateQueries({ queryKey: ["house-profit-overview"] });
    },
    onError: (error) => {
      notifyAdminError(error, "প্ল্যান চালু হয়নি");
      setTypedBudget("");
      // Show what changed (new reminders, or a plan someone else started).
      void preview.refetch();
      void queryClient.invalidateQueries({ queryKey: ["house-outcome-plans"] });
    },
  });

  const update = (change: Partial<FormState>) => {
    setTypedBudget("");
    setForm((current) => ({ ...current, ...change }));
  };
  // Another choice of games makes earlier per-game shares meaningless.
  const setGames = (games: PlayableGameCode[]) =>
    update({ games: PLAN_GAMES.filter((game) => games.includes(game)), custom: null, total: form.custom ? sumCoins(Object.values(form.custom)) : form.total });
  const setDirection = (direction: OutcomePlanDirection) =>
    update({ direction, duration: direction === "loss" && form.duration === UNTIL_STOPPED ? "24" : form.duration });

  const budgets = planBudgets(form);
  const total = form.custom ? sumCoins(form.games.map((game) => form.custom?.[game])) : form.total;
  const allGames = form.games.length === PLAN_GAMES.length;
  const limits = PLAN_PCT_LIMITS[form.direction];
  const isLoss = checked?.direction === "loss";
  const reasonOk = reason.trim().length >= 3;
  const budgetOk = !isLoss || (result !== undefined && typedBudget === result.total_budget);

  const check = () => {
    setShowErrors(true);
    if (!request) return;
    if (isChecked) void preview.refetch();
    else setChecked(request);
  };

  return (
    <Section title="নতুন প্ল্যান" description="পুরোনো সেটিংস বদলাবে না। প্ল্যান শেষ হলে বা থামালে গেম আগের নিয়মে ফিরবে।">
      <div className="space-y-6">
        <fieldset>
          <legend className="font-semibold">1. কোন গেমে</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={allGames} onClick={() => setGames(allGames ? [] : PLAN_GAMES)} className={cn("min-h-11 rounded-full border px-4 font-medium", allGames ? "border-navy bg-navy text-white" : "border-line")}>
              সব গেম
            </button>
            {PLAN_GAMES.map((game) => {
              const on = form.games.includes(game);
              return (
                <button key={game} type="button" aria-pressed={on} onClick={() => setGames(on ? form.games.filter((item) => item !== game) : [...form.games, game])} className={cn("min-h-11 rounded-full border px-4", on ? "border-navy bg-paper font-semibold" : "border-line")}>
                  {GAME_NAMES_BN[game]}
                </button>
              );
            })}
          </div>
          <FieldError id="plan-games-error" message={shown.games} />
        </fieldset>

        <fieldset>
          <legend className="font-semibold">2. লাভ না লস</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {DIRECTIONS.map(({ value, label, hint, icon: Icon }) => {
              const on = form.direction === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDirection(value)}
                  className={cn("flex items-center gap-3 rounded-xl border p-4 text-left", !on ? "border-line" : value === "loss" ? "border-loss bg-loss-soft" : "border-ledger bg-ledger-soft")}
                >
                  <Icon className={cn("size-6 shrink-0", value === "loss" ? "text-loss" : "text-ledger")} aria-hidden="true" />
                  <span><span className="block font-semibold">{label}</span><span className="block text-sm text-muted">{hint}</span></span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-semibold">3. কত আর কতক্ষণ</legend>
          <div className="mt-2 grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="plan-pct" className="text-sm text-muted">{form.direction === "loss" ? "লস" : "লাভ"} ({limits.min}–{limits.max}%)</label>
              <Input id="plan-pct" inputMode="decimal" value={form.pct} onChange={(event) => update({ pct: event.target.value.trim() })} aria-invalid={Boolean(shown.pct)} aria-describedby={shown.pct ? "plan-pct-error" : undefined} className="mt-1 h-11 text-base" />
              <FieldError id="plan-pct-error" message={shown.pct} />
            </div>
            <div>
              <p className="mb-1 text-sm text-muted">কতক্ষণ চলবে</p>
              <AdminSelect label="কতক্ষণ চলবে" value={form.duration} onValueChange={(duration) => update({ duration })} options={PLAN_DURATIONS.filter((item) => !item.direction || item.direction === form.direction)} />
              <FieldError id="plan-duration-error" message={shown.duration} />
            </div>
            <div>
              <label htmlFor="plan-budget" className="text-sm text-muted">মোট সর্বোচ্চ লস, কয়েন {form.direction === "profit" && "(না দিলেও চলবে)"}</label>
              <Input id="plan-budget" inputMode="numeric" value={total} onChange={(event) => update({ total: digits(event.target.value), custom: null })} aria-invalid={Boolean(shown.budget)} aria-describedby={shown.budget ? "plan-budget-error" : undefined} className="mt-1 h-11 text-base" />
              {total && !shown.budget && <p className="mt-1 text-sm text-muted">= {formatCoins(total)} কয়েন</p>}
              <FieldError id="plan-budget-error" message={shown.budget} />
            </div>
          </div>
          {form.games.length > 1 && total !== "" && (
            <div className="mt-4 rounded-xl border border-line p-4">
              <p className="text-sm text-muted">কোন গেমে কত বাজেট। এক গেমের বাজেট শেষ হলে অন্য গেম থেকে নেওয়া হবে না।</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {form.games.map((game) => (
                  <div key={game}>
                    <label htmlFor={`plan-budget-${game}`} className="text-sm">{GAME_NAMES_BN[game]}</label>
                    <Input id={`plan-budget-${game}`} inputMode="numeric" value={budgets[game] ?? ""} onChange={(event) => update({ custom: { ...budgets, [game]: digits(event.target.value) } })} className="mt-1 h-11 text-base" />
                  </div>
                ))}
              </div>
            </div>
          )}
          {!errors.pct && (
            <p className={cn("mt-4 rounded-xl p-3", form.direction === "loss" ? "bg-loss-soft" : "bg-ledger-soft")}>
              {explainPlan(form.direction, Number(form.pct))}
              {total !== "" && total !== "0" && ` সব মিলিয়ে কোম্পানির নিট লস ${formatCoins(total)} কয়েনের বেশি হতে দেওয়া হবে না।`}
              <span className="mt-1 block text-sm text-muted">এটা গড় হিসাব। প্লেয়াররা সব অপশনে বেট করলে কিছু রাউন্ডে টার্গেটে পৌঁছানো যায় না।</span>
            </p>
          )}
        </fieldset>

        <button type="button" onClick={check} disabled={preview.isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy px-5 font-medium text-white disabled:opacity-40">
          {preview.isFetching ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <SearchCheck className="size-4" aria-hidden="true" />}
          {isChecked ? "আবার যাচাই করুন" : "যাচাই করুন ও রিমাইন্ডার দেখুন"}
        </button>
        {checked && !isChecked && <p className="text-sm text-muted">প্ল্যান বদলেছেন, তাই আবার যাচাই করুন।</p>}

        {isChecked && (
          <div className="space-y-5 border-t border-line pt-5" aria-live="polite">
            {preview.isError && <AdminErrorAlert error={preview.error} onRetry={() => void preview.refetch()} compact />}
            {preview.isLoading && <SkeletonBlock className="h-40 w-full" />}
            {result && (
              <>
                <h3 className="font-semibold">4. রিমাইন্ডার দেখে চালু করুন</h3>
                <p className="rounded-xl bg-paper p-3 text-sm">
                  শুরু: <strong>{formatDateTime(result.starts_at)}</strong> · শেষ: <strong>{result.ends_at ? formatDateTime(result.ends_at) : "থামানো পর্যন্ত"}</strong>। এই সময়ের পরে যে রাউন্ডের বেটিং শুরু হবে, সেগুলোতেই প্ল্যান কাজ করবে।
                </p>
                <ReminderList reminders={result.reminders} onSettingsClosed={() => void preview.refetch()} />
                <div>
                  <label htmlFor="plan-reason" className="font-semibold">কেন চালু করছেন?</label>
                  <Textarea id="plan-reason" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} rows={2} className="mt-2 text-base" placeholder="যেমন: নতুন প্লেয়ার বাড়ানোর জন্য" />
                </div>
                <ConfirmDialog
                  trigger={
                    <button type="button" disabled={!result.can_start || !reasonOk || preview.isFetching} className={cn("inline-flex min-h-11 items-center gap-2 rounded-xl px-5 font-medium text-white disabled:opacity-40", isLoss ? "bg-loss" : "bg-ledger")}>
                      <Play className="size-4" aria-hidden="true" /> প্ল্যান চালু করুন
                    </button>
                  }
                  title={isLoss ? "লস প্ল্যান চালু করবেন?" : "লাভের প্ল্যান চালু করবেন?"}
                  description={`${checked.games.map((game) => GAME_NAMES_BN[game.game_code]).join(", ")} · ${explainPlan(checked.direction, checked.target_pct)}`}
                  confirmLabel="হ্যাঁ, চালু করুন"
                  destructive={isLoss}
                  confirmDisabled={!budgetOk || !result.can_start || start.isPending || preview.isFetching}
                  // Close on failure too: the fresh reminders must be seen before trying again.
                  onConfirm={() => start.mutateAsync().catch(() => undefined)}
                >
                  {isLoss && (
                    <div>
                      <p>কোম্পানির সর্বোচ্চ নিট লস: <strong className="text-loss">{formatCoins(result.total_budget)} কয়েন</strong></p>
                      <label htmlFor="plan-confirm" className="mt-3 block text-sm">নিশ্চিত করতে সংখ্যাটা লিখুন: {result.total_budget}</label>
                      <Input id="plan-confirm" inputMode="numeric" autoComplete="off" value={typedBudget} onChange={(event) => setTypedBudget(digits(event.target.value))} className="mt-1 h-11 text-base" />
                    </div>
                  )}
                  <p className="mt-3 text-sm text-muted">চালু করার পর প্ল্যান বদলানো যায় না। বদলাতে হলে থামিয়ে নতুন প্ল্যান দিন, তখন বাজেট আবার শুরু থেকে গোনা হবে।</p>
                </ConfirmDialog>
                <p className="text-sm text-muted">
                  {!result.can_start ? "লাল রিমাইন্ডারগুলো ঠিক করলে চালু করা যাবে।" : !reasonOk ? "চালু করতে কারণ লিখুন (কমপক্ষে 3 অক্ষর)।" : "সব ঠিক আছে, চালু করা যাবে।"}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}
