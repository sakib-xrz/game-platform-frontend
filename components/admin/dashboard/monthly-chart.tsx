"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCoins, formatCoinsShort } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { AnalyticsOverview } from "@/types/admin";

const MONTHS_BN = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

const lastSixMonths = (today: string) => {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (5 - index), 1));
    return date.toISOString().slice(0, 7);
  });
};

const SERIES = [
  { key: "sales", label: "মোট বেট", color: "var(--color-navy)" },
  { key: "points_converted", label: "যোগ হওয়া কয়েন", color: "var(--color-coin)" },
  { key: "profit", label: "কোম্পানির লাভ/লস", color: "var(--color-ledger)" },
] as const;

type SeriesKey = (typeof SERIES)[number]["key"];

export function MonthlyChart({ data, today }: { data: AnalyticsOverview["monthly_series"]; today: string }) {
  const [visible, setVisible] = useState<Record<SeriesKey, boolean>>({ sales: true, points_converted: false, profit: true });
  const byMonth = new Map(data.map((row) => [row.month, row]));
  const rows = lastSixMonths(today).map((month) => {
    const row = byMonth.get(month);
    return {
      month,
      label: `${MONTHS_BN[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`,
      sales: Number(row?.sales ?? 0),
      points_converted: Number(row?.points_converted ?? 0),
      profit: Number(row?.profit ?? 0),
    };
  });

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="চার্টে কী দেখাবে">
        {SERIES.map((series) => (
          <button
            key={series.key}
            type="button"
            aria-pressed={visible[series.key]}
            onClick={() => setVisible({ ...visible, [series.key]: !visible[series.key] })}
            className={cn("flex h-8 items-center gap-2 rounded-full border px-3 text-sm", visible[series.key] ? "border-navy/30 bg-white text-navy" : "border-line bg-paper text-muted")}
          >
            <span className="size-2.5 rounded-full" style={{ background: visible[series.key] ? series.color : "var(--color-line)" }} aria-hidden="true" />
            {series.label}
          </button>
        ))}
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 13, fill: "var(--color-muted)" }} />
            <YAxis tickLine={false} axisLine={false} width={72} tick={{ fontSize: 12, fill: "var(--color-muted)" }} tickFormatter={(value: number) => formatCoinsShort(value)} />
            <ReferenceLine y={0} stroke="var(--color-muted)" />
            <Tooltip
              cursor={{ fill: "var(--color-paper)" }}
              formatter={(value, name) => {
                const amount = Number(value);
                const label = name === "profit" ? (amount < 0 ? "কোম্পানির লস" : "কোম্পানির লাভ") : SERIES.find((series) => series.key === name)?.label ?? String(name);
                return [`${formatCoins(amount)} কয়েন`, label];
              }}
              contentStyle={{ borderRadius: 12, borderColor: "var(--color-line)", fontFamily: "inherit" }}
            />
            {visible.sales && <Bar dataKey="sales" fill="var(--color-navy)" radius={[6, 6, 0, 0]} maxBarSize={28} />}
            {visible.points_converted && <Bar dataKey="points_converted" fill="var(--color-coin)" radius={[6, 6, 0, 0]} maxBarSize={28} />}
            {visible.profit && (
              <Bar dataKey="profit" radius={[6, 6, 0, 0]} maxBarSize={28}>
                {rows.map((row) => <Cell key={row.month} fill={row.profit < 0 ? "var(--color-loss)" : "var(--color-ledger)"} />)}
              </Bar>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-sm text-muted">লাভের বার শূন্য রেখার নিচে আর লাল হলে সেই মাসে কোম্পানি লসে ছিল। বারে আঙুল বা মাউস রাখলে পুরো সংখ্যা দেখাবে।</p>
    </div>
  );
}
