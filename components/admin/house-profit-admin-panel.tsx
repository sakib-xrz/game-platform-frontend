"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Coins, Gauge, RefreshCw, TrendingDown, TrendingUp, Users } from "lucide-react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { HouseProfitSettingsCard } from "@/components/admin/house-profit-settings";
import { BotPolicyCard, PlayerRiskCard } from "@/components/admin/bot-policy-and-risk";
import { adminClient } from "@/lib/admin-client";
import {
  GAME_NAMES_BN,
  MODE_LABELS_BN,
  SOURCE_LABELS_BN,
  STATUS_LABELS_BN,
  formatCoinsBn,
  formatDateTimeBn,
  formatPctBn,
} from "@/lib/house-profit-labels";
import type { HouseProfitPeriod, SteeringMode } from "@/types/admin";

const PERIODS: Array<{ value: HouseProfitPeriod; label: string; hint: string }> = [
  { value: "daily", label: "আজ", hint: "আজকের (বাংলাদেশ সময়) হিসাব" },
  { value: "weekly", label: "৭ দিন", hint: "শেষ ৭ দিনের হিসাব" },
  { value: "monthly", label: "৩০ দিন", hint: "শেষ ৩০ দিনের হিসাব" },
];

const TONE_CLASS = { danger: "border-rose-200 bg-rose-50", warning: "border-amber-200 bg-amber-50", info: "border-sky-200 bg-sky-50", ok: "border-emerald-200 bg-emerald-50" } as const;

const isNegative = (value: string | undefined) => Boolean(value?.startsWith("-"));

export function HouseProfitAdminPanel() {
  const [period, setPeriod] = useState<HouseProfitPeriod>("daily");
  const overview = useQuery({ queryKey: ["house-profit-overview", period], queryFn: () => adminClient.houseProfit.overview(period), refetchInterval: 15_000 });
  const live = useQuery({ queryKey: ["house-profit-live"], queryFn: adminClient.houseProfit.live, refetchInterval: 5_000 });

  const summary = overview.data?.summary;
  const loss = isNegative(summary?.house_profit);
  const periodInfo = PERIODS.find((item) => item.value === period)!;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">লাভ-লস নিয়ন্ত্রণ</h1>
          <p className="mt-1 text-sm text-slate-500">কোম্পানি কত লাভ করছে, প্লেয়ার কত ফেরত পাচ্ছে, আর কোন নিয়ম এখন চলছে — সব এক জায়গায়।</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm" role="tablist" aria-label="সময়কাল">
            {PERIODS.map((item) => (
              <button key={item.value} role="tab" aria-selected={period === item.value} onClick={() => setPeriod(item.value)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${period === item.value ? "bg-slate-950 text-white shadow" : "text-slate-600 hover:text-slate-950"}`}>{item.label}</button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => { void overview.refetch(); void live.refetch(); }} disabled={overview.isFetching} className="gap-2 text-xs">
            <RefreshCw className={`size-3.5 ${overview.isFetching ? "animate-spin" : ""}`} /> রিফ্রেশ
          </Button>
        </div>
      </div>

      {overview.isError && <AdminErrorAlert error={overview.error} onRetry={() => void overview.refetch()} compact />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi title={`কোম্পানির লাভ (${periodInfo.label})`} icon={loss ? <TrendingDown className="size-4 text-rose-600" /> : <TrendingUp className="size-4 text-emerald-600" />} value={summary ? `${loss ? "" : "+"}${formatCoinsBn(summary.house_profit)} কয়েন` : "…"} tone={loss ? "text-rose-600" : "text-emerald-600"} hint={summary ? `মোট বেটের ${formatPctBn(summary.house_kept_pct)} কোম্পানি রেখেছে` : periodInfo.hint} />
        <Kpi title="মোট বেট" icon={<Coins className="size-4 text-amber-500" />} value={summary ? `${formatCoinsBn(summary.total_wagered)} কয়েন` : "…"} hint={summary ? `${summary.total_bets.toLocaleString("bn-BD")}টি বেট` : periodInfo.hint} />
        <Kpi title="প্লেয়ারকে ফেরত" icon={<Gauge className="size-4 text-indigo-500" />} value={summary ? `${formatCoinsBn(summary.total_paid_out)} কয়েন` : "…"} hint={summary ? `মোট বেটের ${formatPctBn(summary.paid_back_pct)} ফেরত গেছে` : periodInfo.hint} />
        <Kpi title="আসল প্লেয়ার" icon={<Users className="size-4 text-sky-500" />} value={summary ? `${summary.total_players.toLocaleString("bn-BD")} জন` : "…"} hint={summary ? `লক্ষ্য পূরণ ${summary.target_status.meeting_target}, লক্ষ্যের নিচে ${summary.target_status.below_target}, লসে ${summary.target_status.losing}` : "বট বাদে"} />
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><Activity className="size-5 text-indigo-600" /> এখন কোন নিয়ম চলছে</CardTitle>
          <CardDescription>প্রতিটি গেমের শেষ রাউন্ডে লাভ নিয়ন্ত্রণ কী সিদ্ধান্ত নিয়েছে। প্রতি ৫ সেকেন্ডে আপডেট হয়।</CardDescription>
        </CardHeader>
        <CardContent>
          {live.isError && <AdminErrorAlert error={live.error} onRetry={() => void live.refetch()} compact />}
          {live.data && !live.data.live_available && <p className="text-sm text-amber-700">লাইভ তথ্য এখন পাওয়া যাচ্ছে না (Redis সংযোগ নেই)। হিসাব ঠিক থাকবে, শুধু এই অংশ খালি দেখাবে।</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {(live.data?.games ?? []).map((game) => {
              const mode = game.last?.mode as SteeringMode | null | undefined;
              const info = mode ? MODE_LABELS_BN[mode] : null;
              const counts = Object.entries(game.modes_today) as Array<[SteeringMode, number]>;
              return (
                <div key={game.game_code} className={`space-y-2 rounded-lg border p-3 ${info ? TONE_CLASS[info.tone] : "border-slate-200"}`}>
                  <p className="text-sm font-bold">{GAME_NAMES_BN[game.game_code]}</p>
                  {info ? (
                    <>
                      <p className="text-sm font-semibold">{info.label}</p>
                      <p className="text-xs leading-relaxed text-slate-600">{info.meaning}</p>
                      {game.last?.target_human_win_rate !== null && game.last?.target_human_win_rate !== undefined && <p className="text-xs text-slate-600">প্লেয়ারের জেতার লক্ষ্য হার: {formatPctBn(game.last.target_human_win_rate * 100)}</p>}
                      <p className="text-xs text-slate-400">সিদ্ধান্তের সময়: {formatDateTimeBn(game.last?.decided_at)}</p>
                    </>
                  ) : <p className="text-xs text-slate-500">আজ এখনো কোনো রাউন্ডের সিদ্ধান্ত হয়নি।</p>}
                  {counts.length > 0 && <div className="flex flex-wrap gap-1 pt-1">{counts.map(([key, count]) => <Badge key={key} variant="outline" className="text-[10px]">{MODE_LABELS_BN[key]?.label ?? key}: {count.toLocaleString("bn-BD")}</Badge>)}</div>}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">গেম অনুযায়ী হিসাব ({periodInfo.label})</CardTitle>
          <CardDescription>প্রতিটি গেম লক্ষ্য পূরণ করছে কিনা, আর কোন সেটিং দিয়ে চলছে।</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-500">
                <th className="py-2">গেম</th><th>অবস্থা</th><th className="text-right">বেট</th><th className="text-right">ফেরত</th><th className="text-right">কোম্পানির লাভ</th><th className="text-right">রেখেছে / লক্ষ্য</th><th>সেটিং</th>
              </tr>
            </thead>
            <tbody>
              {(overview.data?.games ?? []).map((game) => (
                <tr key={game.game_code} className="border-b last:border-0">
                  <td className="py-2 font-semibold">{GAME_NAMES_BN[game.game_code]}<p className="text-xs font-normal text-slate-500">{game.players.toLocaleString("bn-BD")} প্লেয়ার · {game.bets.toLocaleString("bn-BD")} বেট</p></td>
                  <td><Badge variant={STATUS_LABELS_BN[game.status].variant}>{STATUS_LABELS_BN[game.status].label}</Badge></td>
                  <td className="text-right">{formatCoinsBn(game.wagered)}</td>
                  <td className="text-right">{formatCoinsBn(game.paid_out)}</td>
                  <td className={`text-right font-semibold ${isNegative(game.house_profit) ? "text-rose-600" : "text-emerald-600"}`}>{formatCoinsBn(game.house_profit)}</td>
                  <td className="text-right">{formatPctBn(game.house_kept_pct)} / {formatPctBn(game.target_pct)}</td>
                  <td className="text-xs text-slate-500">{SOURCE_LABELS_BN[game.config_source].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">দ্রষ্টব্য: এই হিসাব শুধু সেটেল হওয়া রাউন্ডের আসল প্লেয়ারদের (বট বাদে), বাংলাদেশ সময় অনুযায়ী দিন ধরে। Analytics পেজ সরাসরি সব বেট থেকে হিসাব করে, তাই সেখানে চলতি রাউন্ডের কারণে সামান্য পার্থক্য দেখা যেতে পারে।</p>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">দিনভিত্তিক লাভ-লস</CardTitle>
          <CardDescription>সবুজ = কোম্পানির লাভ, লাল = লস। {period === "monthly" ? "শেষ ৩০ দিন।" : "শেষ ১৪ দিন।"}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer>
              <BarChart data={(overview.data?.daily_chart ?? []).map((row) => ({ ...row, profit: Number(row.house_profit) }))}>
                <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(value: number) => value.toLocaleString("bn-BD", { notation: "compact" })} width={56} />
                <Tooltip formatter={(value) => [`${Number(value).toLocaleString("bn-BD")} কয়েন`, "কোম্পানির লাভ"]} labelFormatter={(label) => `তারিখ: ${label}`} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                  {(overview.data?.daily_chart ?? []).map((row) => <Cell key={row.date} fill={row.is_profit ? "#059669" : "#e11d48"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <HouseProfitSettingsCard />
      <BotPolicyCard />
      <PlayerRiskCard />
    </div>
  );
}

function Kpi({ title, icon, value, hint, tone }: { title: string; icon: React.ReactNode; value: string; hint: string; tone?: string }) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-semibold text-slate-500">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-extrabold tracking-tight ${tone ?? "text-slate-950"}`}>{value}</div>
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      </CardContent>
    </Card>
  );
}
