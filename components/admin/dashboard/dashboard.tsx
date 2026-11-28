"use client";

import { gameNameBn } from "@/lib/house-profit-labels";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { Coins, EmptyState, ExplainPanel, LedgerEquation, PageHeader, ProfitLoss, ResponsiveTable, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { METRIC_MEANING } from "@/lib/admin-explain";
import { formatCoins, formatCount, formatPct, formatTime } from "@/lib/admin-format";
import type { AnalyticsOverview } from "@/types/admin";
import { MonthlyChart } from "./monthly-chart";
import { PlayersSection } from "./players";
import { defaultPeriod, dhakaDate, periodLabel, periodQuery, PeriodPicker, type Period } from "./period";

const keptPct = (bets: string, profit: string) => {
  const total = Number(bets);
  return total > 0 ? (Number(profit) / total) * 100 : null;
};

function Freshness({ data }: { data?: AnalyticsOverview }) {
  if (!data) return null;
  if (data.data_catching_up) {
    return (
      <p className="mt-3 flex items-start gap-2 rounded-xl bg-coin-soft px-3 py-2 text-sm text-navy">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coin" />
        পুরোনো ডেটার হিসাব তৈরি হচ্ছে, তাই কিছু সংখ্যা এখনো অসম্পূর্ণ। কয়েক মিনিট পর রিফ্রেশ করুন; না ঠিক হলে ব্যাকএন্ডের worker চালু আছে কিনা দেখুন।
      </p>
    );
  }
  if (!data.data_as_of) return null;
  return <p className="mt-2 text-sm text-muted">হিসাব {formatTime(data.data_as_of)} পর্যন্ত — প্রতি মিনিটে আপডেট হয়।</p>;
}

export function Dashboard() {
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const today = dhakaDate();
  const overview = useQuery({
    queryKey: ["admin", "analytics", "overview", period.from, period.to],
    queryFn: () => adminClient.analyticsOverview(periodQuery(period)),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const sixMonthsFrom = (() => {
    const [year, month] = today.split("-").map(Number) as [number, number];
    return new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 10);
  })();
  const chart = useQuery({
    queryKey: ["admin", "analytics", "chart", sixMonthsFrom, today],
    queryFn: () => adminClient.analyticsOverview(periodQuery({ preset: "custom", from: sixMonthsFrom, to: today })),
    staleTime: 60_000,
  });

  const summary = overview.data?.summary;
  const kept = summary ? keptPct(summary.accepted_stake, summary.profit) : null;

  return (
    <div>
      <PageHeader title="ড্যাশবোর্ড" description="কোম্পানি কত লাভ করছে, প্লেয়াররা কত খেলছে আর কত কয়েন আসছে-যাচ্ছে — সব এক জায়গায়।">
        <Freshness data={overview.data} />
      </PageHeader>

      <PeriodPicker value={period} onChange={setPeriod} />

      {overview.isError && !overview.data && <AdminErrorAlert error={overview.error} onRetry={() => void overview.refetch()} compact />}

      <div className="space-y-6" aria-busy={overview.isFetching}>
        {summary ? (
          <LedgerEquation
            terms={[
              { label: "প্লেয়ারদের মোট বেট", value: summary.accepted_stake },
              { label: "প্লেয়ারকে ফেরত (জয়)", value: summary.payout, op: "−" },
              { label: "বাতিল রাউন্ডে রিফান্ড", value: summary.refunded_stake, op: "−" },
            ]}
            resultLabel={`কোম্পানির লাভ · ${periodLabel(period)}`}
            result={summary.profit}
            caption={
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {kept === null
                    ? "এই সময়ে কোনো বেট হয়নি।"
                    : kept >= 0
                      ? `প্রতি 100 কয়েন বেটে কোম্পানি রেখেছে ${formatPct(kept)} — বাকিটা প্লেয়াররা ফেরত পেয়েছে।`
                      : `প্লেয়াররা বেটের চেয়ে বেশি জিতেছে: প্রতি 100 কয়েন বেটে কোম্পানির লস ${formatPct(-kept)}।`}
                </span>
                <ExplainPanel
                  title="কোম্পানির লাভ কীভাবে হিসাব হলো"
                  intro={`${periodLabel(period)} (${period.from} থেকে ${period.to}, বাংলাদেশ সময়)। শুধু আসল প্লেয়ারদের হিসাব, বট বাদ।`}
                  steps={[
                    { label: "প্লেয়ারদের মোট বেট", value: `${formatCoins(summary.accepted_stake)} কয়েন`, note: METRIC_MEANING.bets },
                    { label: "বাদ: প্লেয়ারকে ফেরত", value: `${formatCoins(summary.payout)} কয়েন`, note: METRIC_MEANING.payout },
                    { label: "বাদ: রিফান্ড", value: `${formatCoins(summary.refunded_stake)} কয়েন`, note: METRIC_MEANING.refund },
                    { label: "ফলাফল", value: <ProfitLoss value={summary.profit} short={false} />, note: "বেট − ফেরত − রিফান্ড। ঋণাত্মক হলে কোম্পানির লস।" },
                  ]}
                  footer="প্লেয়াররা কত কয়েন যোগ বা তুলেছে (টপ-আপ/তোলা) তা এই লাভের হিসাবে ধরা হয় না — ওটা শুধু কয়েন আসা-যাওয়া।"
                />
              </span>
            }
          />
        ) : (
          <SkeletonBlock className="h-36 w-full" />
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="সক্রিয় প্লেয়ার" value={summary ? formatCount(summary.human_players) : "…"} explain={METRIC_MEANING.activePlayers} hint="অন্তত একটি বেট করেছে" />
          <StatCard
            label="হারছে এমন প্লেয়ার"
            value={summary ? formatCount(summary.human_losers) : "…"}
            explain={METRIC_MEANING.losingPlayers}
            hint={summary && summary.human_players > 0 ? `সক্রিয়দের ${formatPct((summary.human_losers / summary.human_players) * 100, 0)}` : undefined}
          />
          <StatCard label="প্লেয়াররা কয়েন এনেছে" value={summary ? <Coins value={summary.points_converted} /> : "…"} explain={METRIC_MEANING.coinsAdded} hint={summary ? `${formatCount(summary.deposit_count)} বার টপ-আপ` : undefined} />
          <StatCard label="প্লেয়াররা কয়েন তুলেছে" value={summary ? <Coins value={summary.withdrawals} /> : "…"} explain={METRIC_MEANING.withdrawn} hint={summary ? `${formatCount(summary.withdrawal_count)} বার` : undefined} />
        </div>

        <Section title="গেম অনুযায়ী" description="কোন গেমে কত বেট হয়েছে আর কোম্পানির কত লাভ বা লস হয়েছে।">
          <ResponsiveTable
            caption="গেম অনুযায়ী লাভ-লস"
            rows={overview.data?.by_game ?? []}
            rowKey={(row) => row.game_code}
            loading={overview.isLoading}
            empty={<EmptyState title="এই সময়ে কোনো গেমে বেট হয়নি" />}
            columns={[
              { key: "game", header: "গেম", primary: true, cell: (row) => gameNameBn(row.game_code, row.game_name) },
              { key: "bets", header: "বেট", align: "right", cell: (row) => <Coins value={row.accepted_stake} /> },
              { key: "payout", header: "প্লেয়ারকে ফেরত", align: "right", cell: (row) => <Coins value={row.payout} /> },
              { key: "profit", header: "কোম্পানির লাভ/লস", align: "right", cell: (row) => <ProfitLoss value={row.profit} /> },
              {
                key: "kept",
                header: "রেখেছে",
                align: "right",
                cell: (row) => {
                  const value = keptPct(row.accepted_stake, row.profit);
                  return value === null ? "—" : formatPct(value);
                },
              },
            ]}
          />
        </Section>

        <Section title="মাসভিত্তিক অবস্থা" description="শেষ 6 মাসের বেট, কয়েন আসা আর কোম্পানির লাভ-লস তুলনা করুন।">
          {chart.isError ? (
            <AdminErrorAlert error={chart.error} onRetry={() => void chart.refetch()} compact />
          ) : chart.data ? (
            <MonthlyChart data={chart.data.monthly_series} today={today} />
          ) : (
            <SkeletonBlock className="h-72 w-full" />
          )}
        </Section>

        <PlayersSection period={period} />
      </div>
    </div>
  );
}
