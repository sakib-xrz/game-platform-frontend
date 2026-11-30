"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Square } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/admin-ui";
import { EmptyState, ProfitLoss, ResponsiveTable, Section } from "@/components/admin/ui";
import { Textarea } from "@/components/ui/textarea";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatCount, formatDateTime } from "@/lib/admin-format";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { actualResult, PLAN_END_REASON_BN, PLAN_STATE_BN, planTitle } from "@/lib/outcome-plan";
import { cn } from "@/lib/utils";
import type { OutcomePlan, OutcomePlanList } from "@/types/admin";

/** Stops one plan, or all of them when `plan` is missing. */
function StopButton({ plan, children }: { plan?: OutcomePlan; children: ReactNode }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const id = `stop-reason-${plan?.id ?? "all"}`;
  const stop = useMutation({
    mutationFn: () => (plan ? adminClient.outcomePlans.stop(plan.id, reason.trim()) : adminClient.outcomePlans.stopAll(reason.trim())),
    onSuccess: async (list) => {
      queryClient.setQueryData(["house-outcome-plans"], list);
      setReason("");
      toast.success(plan ? "প্ল্যান থামানো হয়েছে" : "সব প্ল্যান থামানো হয়েছে", { description: "পরের ফল থেকে আগের সাধারণ নিয়ম চলবে।" });
      await queryClient.invalidateQueries({ queryKey: ["house-profit-overview"] });
    },
    onError: (error) => {
      notifyAdminError(error, "থামানো যায়নি");
      void queryClient.invalidateQueries({ queryKey: ["house-outcome-plans"] });
    },
  });
  return (
    <ConfirmDialog
      trigger={
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-loss/40 px-4 font-medium text-loss">
          <Square className="size-4" aria-hidden="true" /> {children}
        </button>
      }
      title={plan ? `${GAME_NAMES_BN[plan.game_code]}: প্ল্যান থামাবেন?` : "সব প্ল্যান থামাবেন?"}
      description="সাথে সাথে থামবে। যে রাউন্ডের ফল আগেই ঠিক হয়েছে, সেটা বদলাবে না এবং প্ল্যানের হিসাবেই থাকবে।"
      confirmLabel="থামান"
      destructive
      confirmDisabled={reason.trim().length < 3 || stop.isPending}
      onConfirm={() => stop.mutateAsync().catch(() => undefined)}
    >
      <label htmlFor={id} className="font-medium">কেন থামাচ্ছেন?</label>
      <Textarea id={id} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} rows={2} className="mt-1 text-base" placeholder="কমপক্ষে 3 অক্ষর" />
    </ConfirmDialog>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/** How much of the loss budget is used (never below 0% or above 100%). */
function BudgetBar({ plan }: { plan: OutcomePlan }) {
  if (plan.loss_budget_coins === null || plan.budget_left === null) return null;
  const budget = BigInt(plan.loss_budget_coins);
  const left = BigInt(plan.budget_left);
  const used = left >= budget ? 0 : Number(((budget - left) * 100n) / budget);
  return (
    <div className="mt-3">
      <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="লসের বাজেট কত খরচ হয়েছে" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-full rounded-full", used >= 80 ? "bg-loss" : "bg-coin")} style={{ width: `${used}%` }} />
      </div>
      <p className="mt-1 text-sm text-muted">
        বাজেট {formatCoins(plan.loss_budget_coins)} কয়েন · আর সর্বোচ্চ লস হতে পারে <span className="font-semibold text-navy">{formatCoins(plan.budget_left)}</span>
      </p>
    </div>
  );
}

function GameCard({ game, canManage }: { game: OutcomePlanList["games"][number]; canManage: boolean }) {
  const { plan } = game;
  return (
    <article className={cn("flex flex-col rounded-xl border p-4", !plan ? "border-line" : plan.direction === "loss" ? "border-loss/40 bg-loss-soft/40" : "border-ledger/40 bg-ledger-soft/40")}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-navy">{GAME_NAMES_BN[game.game_code]}</h3>
        <span className="shrink-0 rounded-full border border-line bg-white px-2 py-0.5 text-sm">{plan ? PLAN_STATE_BN[plan.state] : "সাধারণ নিয়ম"}</span>
      </div>
      {!plan ? (
        <p className="mt-2 text-sm text-muted">কোনো প্ল্যান নেই। আগের সেটিংসে চলছে, লাভের লক্ষ্য {game.normal_target_pct}%।</p>
      ) : (
        <>
          <p className={cn("mt-1 text-xl font-bold", plan.direction === "loss" ? "text-loss" : "text-ledger")}>টার্গেট: {planTitle(plan)}</p>
          <dl className="mt-2 space-y-1 text-sm">
            <Fact label="এখন পর্যন্ত">{actualResult(plan.totals.house_kept_pct)}</Fact>
            <Fact label="কোম্পানির লাভ/লস"><ProfitLoss value={plan.totals.house_profit} /></Fact>
            <Fact label="শুরু">{formatDateTime(plan.starts_at)}</Fact>
            <Fact label="শেষ">{plan.ends_at ? formatDateTime(plan.ends_at) : "থামানো পর্যন্ত"}</Fact>
            <Fact label="রাউন্ড">{formatCount(plan.totals.rounds)}</Fact>
            <Fact label="টার্গেটে পৌঁছানো যায়নি">{formatCount(plan.totals.unreachable_rounds)} রাউন্ড</Fact>
            <Fact label="সীমার কারণে অপশন বাদ">{formatCount(plan.totals.limited_rounds)} রাউন্ড</Fact>
          </dl>
          <BudgetBar plan={plan} />
          {canManage && <div className="mt-auto pt-3"><StopButton plan={plan}>থামান</StopButton></div>}
        </>
      )}
    </article>
  );
}

export function PlanStatus({ list, canManage }: { list: OutcomePlanList; canManage: boolean }) {
  const active = list.games.filter((game) => game.plan).length;
  return (
    <Section
      title="এখন কোন গেম কীভাবে চলছে"
      description="টার্গেট হলো অনেক রাউন্ডের গড়। অল্প রাউন্ডে আসল ফল কম-বেশি হবে। যে রাউন্ডের ফল ঠিক হয়েছে, সেটাও হিসাবে ধরা আছে।"
      actions={canManage && active > 0 ? <StopButton>সব থামান</StopButton> : undefined}
    >
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {list.games.map((game) => <GameCard key={game.game_code} game={game} canManage={canManage} />)}
      </div>
    </Section>
  );
}

export function PlanHistory({ plans }: { plans: OutcomePlan[] }) {
  return (
    <Section title="আগের প্ল্যান" description="সবচেয়ে নতুন প্ল্যানগুলো আগে।">
      <ResponsiveTable
        rows={plans}
        rowKey={(plan) => plan.id}
        caption="আগের লাভ/লস প্ল্যান"
        empty={<EmptyState title="এখনো কোনো প্ল্যান শেষ হয়নি" />}
        columns={[
          { key: "game", header: "গেম", primary: true, cell: (plan) => GAME_NAMES_BN[plan.game_code] },
          { key: "target", header: "টার্গেট", cell: (plan) => planTitle(plan) },
          { key: "actual", header: "আসল ফল", cell: (plan) => actualResult(plan.totals.house_kept_pct) },
          { key: "profit", header: "লাভ/লস", align: "right", cell: (plan) => <ProfitLoss value={plan.totals.house_profit} /> },
          { key: "ended", header: "শেষ", cell: (plan) => formatDateTime(plan.ended_at) },
          { key: "why", header: "কীভাবে শেষ", cell: (plan) => (plan.end_reason ? PLAN_END_REASON_BN[plan.end_reason] : PLAN_STATE_BN[plan.state]) },
          { key: "reason", header: "চালুর কারণ", hideOnMobile: true, cell: (plan) => <span className="text-sm text-muted">{plan.reason}</span> },
        ]}
      />
    </Section>
  );
}
