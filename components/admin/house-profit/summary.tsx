"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { Coins, ExplainPanel, LedgerEquation, ProfitLoss, ResponsiveTable, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { METRIC_MEANING } from "@/lib/admin-explain";
import { formatCoins, formatCoinsShort, formatCount, formatPct, formatRelative } from "@/lib/admin-format";
import { GAME_NAMES_BN, MODE_LABELS_BN, SOURCE_LABELS_BN, STATUS_LABELS_BN } from "@/lib/house-profit-labels";
import { cn } from "@/lib/utils";
import type { HouseProfitPeriod, SteeringMode } from "@/types/admin";

const PERIODS: Array<{ value: HouseProfitPeriod; label: string }> = [
  { value: "daily", label: "আজ" },
  { value: "weekly", label: "শেষ 7 দিন" },
  { value: "monthly", label: "শেষ 30 দিন" },
];

const STATUS_TONE = {
  success: "bg-ledger-soft text-ledger",
  warning: "bg-coin-soft text-coin",
  destructive: "bg-loss-soft text-loss",
  secondary: "bg-paper text-muted",
} as const;

const MODE_TONE = { danger: "border-loss/40 bg-loss-soft", warning: "border-coin/40 bg-coin-soft", info: "border-line bg-paper", ok: "border-ledger/30 bg-ledger-soft" } as const;

export function HouseProfitSummary() {
  const [period, setPeriod] = useState<HouseProfitPeriod>("daily");
  const overview = useQuery({ queryKey: ["house-profit-overview", period], queryFn: () => adminClient.houseProfit.overview(period), refetchInterval: 15_000, placeholderData: keepPreviousData });
  const live = useQuery({ queryKey: ["house-profit-live"], queryFn: adminClient.houseProfit.live, refetchInterval: 5_000 });
  const summary = overview.data?.summary;
  const label = PERIODS.find((item) => item.value === period)!.label;

  return (
    <div className="space-y-6">
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="সময়কাল">
        {PERIODS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={period === item.value}
            onClick={() => setPeriod(item.value)}
            className={cn("h-9 shrink-0 rounded-full border px-4 text-sm font-medium", period === item.value ? "border-navy bg-navy text-white" : "border-line bg-white")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {overview.isError && !overview.data && <AdminErrorAlert error={overview.error} onRetry={() => void overview.refetch()} compact />}

      {summary ? (
        <LedgerEquation
          terms={[
            { label: "প্লেয়ারদের মোট বেট", value: summary.total_wagered },
            { label: "প্লেয়ারকে ফেরত", value: summary.total_paid_out, op: "−" },
          ]}
          resultLabel={`কোম্পানির লাভ · ${label}`}
          result={summary.house_profit}
          caption={
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>প্রতি 100 কয়েন বেটে কোম্পানি রেখেছে {formatPct(summary.house_kept_pct)}, প্লেয়াররা ফেরত পেয়েছে {formatPct(summary.paid_back_pct)}।</span>
              <ExplainPanel
                title="এই হিসাব কীভাবে হলো"
                intro="শুধু সেটেল হওয়া রাউন্ডের আসল প্লেয়ারদের হিসাব (বট বাদ), বাংলাদেশ সময় অনুযায়ী দিন।"
                steps={[
                  { label: "প্লেয়ারদের মোট বেট", value: `${formatCoins(summary.total_wagered)} কয়েন`, note: METRIC_MEANING.bets },
                  { label: "বাদ: প্লেয়ারকে ফেরত", value: `${formatCoins(summary.total_paid_out)} কয়েন`, note: METRIC_MEANING.payout },
                  { label: "কোম্পানির লাভ", value: <ProfitLoss value={summary.house_profit} short={false} /> },
                  { label: "কোম্পানি রেখেছে", value: formatPct(summary.house_kept_pct), note: "লাভ ÷ মোট বেট × 100। এটাকেই নিয়মের “কোম্পানির লাভের লক্ষ্য”-এর সাথে মেলানো হয়।" },
                ]}
                footer="ড্যাশবোর্ডের লাভে বাতিল রাউন্ডের রিফান্ডও বাদ দেওয়া হয় আর চলতি রাউন্ডও ধরা হয়, তাই দুটো সংখ্যায় সামান্য পার্থক্য দেখা যেতে পারে।"
              />
            </span>
          }
        />
      ) : (
        <SkeletonBlock className="h-36 w-full" />
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="আসল প্লেয়ার" value={summary ? formatCount(summary.total_players) : "…"} explain={METRIC_MEANING.activePlayers} />
        <StatCard label="মোট বেট সংখ্যা" value={summary ? formatCount(summary.total_bets) : "…"} />
        <StatCard
          label="গেমগুলোর অবস্থা"
          value={summary ? `${summary.target_status.meeting_target} / ${overview.data?.games.length ?? 4}` : "…"}
          hint={summary ? `লক্ষ্য পূরণ করেছে। লসে ${summary.target_status.losing}টি, লক্ষ্যের নিচে ${summary.target_status.below_target}টি, প্ল্যান চলছে ${summary.target_status.plan_running}টি।` : undefined}
          tone={summary && summary.target_status.losing > 0 ? "loss" : "neutral"}
        />
      </div>

      <Section title={<span className="flex items-center gap-2"><Activity className="size-5 text-coin" /> এখন কোন নিয়ম চলছে</span>} description="প্রতিটি গেমের শেষ রাউন্ডে লাভ নিয়ন্ত্রণ কী সিদ্ধান্ত নিয়েছে। প্রতি 5 সেকেন্ডে আপডেট হয়।">
        {live.isError && <AdminErrorAlert error={live.error} onRetry={() => void live.refetch()} compact />}
        {live.data && !live.data.live_available && <p className="mb-3 rounded-xl bg-coin-soft p-3 text-sm">লাইভ তথ্য এখন পাওয়া যাচ্ছে না (Redis সংযোগ নেই)। হিসাব ঠিক থাকবে, শুধু এই অংশ খালি থাকবে।</p>}
        {live.isLoading && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((index) => <SkeletonBlock key={index} className="h-32" />)}</div>}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(live.data?.games ?? []).map((game) => {
            const mode = game.last?.mode as SteeringMode | null | undefined;
            const info = mode ? MODE_LABELS_BN[mode] : null;
            const counts = Object.entries(game.modes_today) as Array<[SteeringMode, number]>;
            return (
              <div key={game.game_code} className={cn("rounded-xl border p-4", info ? MODE_TONE[info.tone] : "border-line")}>
                <p className="text-sm text-muted">{GAME_NAMES_BN[game.game_code]}</p>
                {info ? (
                  <>
                    <p className="mt-0.5 font-semibold">{info.label}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{info.meaning}</p>
                    <p className="mt-2 text-xs text-muted">{formatRelative(game.last?.decided_at)}</p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted">আজ এখনো কোনো রাউন্ড হয়নি।</p>
                )}
                {counts.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-muted">আজ কোন নিয়ম কতবার</summary>
                    <ul className="mt-1 space-y-0.5">{counts.map(([key, count]) => <li key={key} className="flex justify-between gap-2"><span>{MODE_LABELS_BN[key]?.label ?? key}</span><span className="font-medium">{count}</span></li>)}</ul>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={`গেম অনুযায়ী · ${label}`} description="প্রতিটি গেম লক্ষ্য পূরণ করছে কিনা আর কোন নিয়ম দিয়ে চলছে।">
        <ResponsiveTable
          rows={overview.data?.games ?? []}
          rowKey={(row) => row.game_code}
          loading={overview.isLoading}
          columns={[
            { key: "game", header: "গেম", primary: true, cell: (row) => GAME_NAMES_BN[row.game_code] },
            { key: "status", header: "অবস্থা", cell: (row) => <span className={cn("rounded-full px-2 py-0.5 text-sm font-medium", STATUS_TONE[STATUS_LABELS_BN[row.status].variant])}>{STATUS_LABELS_BN[row.status].label}</span> },
            { key: "bets", header: "বেট", align: "right", cell: (row) => <Coins value={row.wagered} /> },
            { key: "profit", header: "লাভ/লস", align: "right", cell: (row) => <ProfitLoss value={row.house_profit} /> },
            { key: "kept", header: "রেখেছে / লক্ষ্য", align: "right", cell: (row) => `${formatPct(row.house_kept_pct)} / ${formatPct(row.target_pct)}` },
            { key: "source", header: "নিয়ম", hideOnMobile: true, cell: (row) => <span className="text-sm text-muted">{SOURCE_LABELS_BN[row.config_source].label}</span> },
          ]}
        />
      </Section>

      <Section title="দিনভিত্তিক লাভ-লস" description={`সবুজ = লাভ, লাল = লস। ${period === "monthly" ? "শেষ 30 দিন" : "শেষ 14 দিন"}।`}>
        {overview.isLoading && <SkeletonBlock className="h-64 w-full" />}
        <div className={overview.isLoading ? "hidden" : "h-64 w-full"}>
          <ResponsiveContainer>
            <BarChart data={(overview.data?.daily_chart ?? []).map((row) => ({ ...row, profit: Number(row.house_profit) }))}>
              <CartesianGrid vertical={false} stroke="var(--color-line)" />
              <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(8)} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--color-muted)" }} />
              <YAxis width={72} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--color-muted)" }} tickFormatter={(value: number) => formatCoinsShort(value)} />
              <ReferenceLine y={0} stroke="var(--color-muted)" />
              <Tooltip cursor={{ fill: "var(--color-paper)" }} formatter={(value) => [`${formatCoins(Number(value))} কয়েন`, Number(value) < 0 ? "লস" : "লাভ"]} labelFormatter={(value) => `তারিখ ${value}`} contentStyle={{ borderRadius: 12, borderColor: "var(--color-line)" }} />
              <Bar dataKey="profit" radius={[4, 4, 0, 0]} maxBarSize={22}>
                {(overview.data?.daily_chart ?? []).map((row) => <Cell key={row.date} fill={row.is_profit ? "var(--color-ledger)" : "var(--color-loss)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>
    </div>
  );
}
