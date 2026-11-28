"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminClient } from "@/lib/admin-client";
import { formatCompactAmount, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnalyticsUserRow } from "@/types/admin";

type ChartSeriesKey = "sales" | "points_converted" | "profit";

const CHART_SERIES: Array<{
  key: ChartSeriesKey;
  label: string;
  color: string;
}> = [
  { key: "sales", label: "মোট বেট (কয়েন)", color: "#0f172a" },
  { key: "points_converted", label: "যোগ হওয়া কয়েন", color: "#0ea5e9" },
  { key: "profit", label: "কোম্পানির লাভ", color: "#10b981" },
];

function formatDisplayDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatMonthLabel(value: string) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatAxisTick(value: number) {
  return formatCompactAmount(Math.round(value));
}

function lastSixMonthKeys(reference = new Date()) {
  const keys: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(
      Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() - offset, 1),
    );
    keys.push(date.toISOString().slice(0, 7));
  }
  return keys;
}

function chartWindowQuery(reference = new Date()) {
  const keys = lastSixMonthKeys(reference);
  const from = `${keys[0]}-01`;
  const to = toInputDate(reference);
  return buildOverviewQuery(from, to);
}

const DHAKA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD of an instant in Asia/Dhaka (the business day used by the server). */
function toInputDate(date: Date) {
  return DHAKA_DATE.format(date);
}

function daysAgo(days: number) {
  // Dhaka has no daylight saving, so whole-day offsets are exact.
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

/** Noon (Dhaka) on the first day of the current Dhaka month. */
function startOfUtcMonth() {
  const [year, month] = toInputDate(new Date()).split("-");
  return new Date(`${year}-${month}-01T12:00:00+06:00`);
}

const DATE_PRESETS = [
  {
    id: "today",
    label: "আজ",
    from: () => new Date(),
    to: () => new Date(),
  },
  {
    id: "7d",
    label: "শেষ ৭ দিন",
    from: () => daysAgo(6),
    to: () => new Date(),
  },
  {
    id: "30d",
    label: "শেষ ৩০ দিন",
    from: () => daysAgo(29),
    to: () => new Date(),
  },
  {
    id: "month",
    label: "এই মাস",
    from: () => startOfUtcMonth(),
    to: () => new Date(),
  },
] as const;

function buildOverviewQuery(from: string, to: string) {
  const params = new URLSearchParams();
  // Business days (Asia/Dhaka) — they match the server's daily rollups exactly.
  if (from) params.set("from_date", from);
  if (to) params.set("to_date", to);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function buildUsersQuery(input: {
  search: string;
  appId: string;
  from: string;
  to: string;
  page: number;
  limit: number;
  sort: string;
  sortDir: string;
}) {
  const params = new URLSearchParams({
    page: String(input.page),
    limit: String(input.limit),
    sort: input.sort,
    sort_dir: input.sortDir,
    players_only: "true",
  });
  if (input.search) params.set("search", input.search);
  if (input.appId && input.appId !== "all")
    params.set("platform_app_id", input.appId);
  if (input.from) params.set("from_date", input.from);
  if (input.to) params.set("to_date", input.to);
  return `?${params.toString()}`;
}

function buildUserDetailQuery(
  from: string,
  to: string,
  page: number,
  limit = 50,
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (from) params.set("from_date", from);
  if (to) params.set("to_date", to);
  return `?${params.toString()}`;
}

function signedTone(value: string | number | bigint) {
  const amount = typeof value === "bigint" ? value : BigInt(value);
  if (amount > 0n) return "positive" as const;
  if (amount < 0n) return "negative" as const;
  return "neutral" as const;
}

function toneClass(tone: "neutral" | "positive" | "negative") {
  if (tone === "positive") return "text-emerald-600";
  if (tone === "negative") return "text-rose-600";
  return "text-slate-950";
}

const KPI_ICON_STYLES = {
  neutral: "bg-slate-100 text-slate-600",
  positive: "bg-emerald-50 text-emerald-600",
  negative: "bg-rose-50 text-rose-600",
  accent: "bg-sky-50 text-sky-600",
} as const;

function KpiCard({
  title,
  value,
  icon: Icon,
  tone = "neutral",
  iconTone = "neutral",
  loading = false,
}: {
  title: string;
  value: string;
  icon: typeof Coins;
  tone?: "neutral" | "positive" | "negative";
  iconTone?: keyof typeof KPI_ICON_STYLES;
  loading?: boolean;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="min-w-0 space-y-1">
          <CardDescription className="text-xs font-medium tracking-wide uppercase">
            {title}
          </CardDescription>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-28" />
          ) : (
            <CardTitle
              className={cn(
                "mt-1 text-3xl font-semibold tracking-tight",
                toneClass(tone),
              )}
            >
              {formatInteger(value)}
            </CardTitle>
          )}
        </div>
        <div className={cn("rounded-xl p-2.5", KPI_ICON_STYLES[iconTone])}>
          <Icon className="size-5" />
        </div>
      </CardHeader>
    </Card>
  );
}

function BreakdownCard({
  title,
  value,
  caption,
  rows,
}: {
  title: string;
  value: string;
  caption: string;
  rows: Array<{
    label: string;
    value: string;
    tone?: "neutral" | "positive" | "negative";
  }>;
}) {
  return (
    <Card className="h-full gap-5 py-5">
      <CardHeader className="px-5">
        <CardDescription className="truncate text-[11px] font-medium tracking-[0.16em] text-slate-500 uppercase">
          {title}
        </CardDescription>
        <CardTitle className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
          {formatInteger(value)}
        </CardTitle>
        <p className="mt-1 text-xs text-slate-500">{caption}</p>
      </CardHeader>
      <CardContent className="mt-auto px-5">
        <dl className="space-y-2 border-t border-slate-100 pt-3">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-baseline justify-between gap-3"
            >
              <dt className="text-xs text-slate-500">{row.label}</dt>
              <dd
                className={cn(
                  "text-sm font-medium tabular-nums",
                  toneClass(row.tone ?? "neutral"),
                )}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-rose-700">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="size-3.5" />
        আবার চেষ্টা করুন
      </Button>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <KpiCard key={index} title="লোড হচ্ছে" value="0" icon={Users} loading />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index} className="h-full gap-5 py-5">
            <CardHeader className="px-5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-7 w-28" />
              <Skeleton className="mt-2 h-3 w-16" />
            </CardHeader>
            <CardContent className="mt-auto space-y-2 px-5">
              <Skeleton className="h-px w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-2 h-4 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-85 w-full rounded-xl" />
        </CardContent>
      </Card>
    </>
  );
}

function UsersTableSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
    </div>
  );
}

function UserDetailSkeleton() {
  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-xl border border-slate-200 p-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-2 h-6 w-24" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

export function AnalyticsAdminPanel() {
  const [draftFrom, setDraftFrom] = useState(() =>
    toInputDate(startOfUtcMonth()),
  );
  const [draftTo, setDraftTo] = useState(() => toInputDate(new Date()));
  const [from, setFrom] = useState(draftFrom);
  const [to, setTo] = useState(draftTo);
  const [activePreset, setActivePreset] = useState<
    (typeof DATE_PRESETS)[number]["id"] | "custom"
  >("month");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [appId, setAppId] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [sort, setSort] = useState("company_profit");
  const [sortDir, setSortDir] = useState("desc");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detailPage, setDetailPage] = useState(1);
  const [visibleSeries, setVisibleSeries] = useState<
    Record<ChartSeriesKey, boolean>
  >({
    sales: true,
    points_converted: true,
    profit: true,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const applyDateRange = (
    nextFrom = draftFrom,
    nextTo = draftTo,
    preset: typeof activePreset = "custom",
  ) => {
    setFrom(nextFrom);
    setTo(nextTo);
    setActivePreset(preset);
    setPage(1);
  };

  const applyPreset = (presetId: (typeof DATE_PRESETS)[number]["id"]) => {
    const preset = DATE_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    const nextFrom = toInputDate(preset.from());
    const nextTo = toInputDate(preset.to());
    setDraftFrom(nextFrom);
    setDraftTo(nextTo);
    applyDateRange(nextFrom, nextTo, presetId);
  };

  const overviewQuery = buildOverviewQuery(from, to);
  const usersQuery = buildUsersQuery({
    search: debounced,
    appId,
    from,
    to,
    page,
    limit,
    sort,
    sortDir,
  });

  const overview = useQuery({
    queryKey: ["admin", "analytics", "overview", overviewQuery],
    queryFn: () => adminClient.analyticsOverview(overviewQuery),
    placeholderData: keepPreviousData,
  });

  const chartQuery = useMemo(() => chartWindowQuery(), []);
  const chartOverview = useQuery({
    queryKey: ["admin", "analytics", "overview", "last-6-months", chartQuery],
    queryFn: () => adminClient.analyticsOverview(chartQuery),
  });

  const users = useQuery({
    queryKey: ["admin", "analytics", "users", usersQuery],
    queryFn: () => adminClient.analyticsUsers(usersQuery),
  });

  const apps = useQuery({
    queryKey: ["admin", "platform-users", "apps"],
    queryFn: () => adminClient.platformUserApps(),
  });

  const detailQuery = selectedUserId
    ? buildUserDetailQuery(from, to, detailPage)
    : "";

  const userDetail = useQuery({
    queryKey: [
      "admin",
      "analytics",
      "user-detail",
      selectedUserId,
      detailQuery,
    ],
    queryFn: () =>
      adminClient.analyticsUserDetail(selectedUserId!, detailQuery),
    enabled: Boolean(selectedUserId),
    placeholderData: keepPreviousData,
  });

  const chartData = useMemo(() => {
    const byMonth = new Map(
      (chartOverview.data?.monthly_series ?? []).map((row) => [row.month, row]),
    );
    return lastSixMonthKeys().map((month) => {
      const row = byMonth.get(month);
      return {
        month,
        label: formatMonthLabel(month),
        sales: Number(row?.sales ?? 0),
        points_converted: Number(row?.points_converted ?? 0),
        profit: Number(row?.profit ?? 0),
      };
    });
  }, [chartOverview.data?.monthly_series]);

  const chartTotals = useMemo(() => {
    return chartData.reduce(
      (totals, row) => ({
        sales: totals.sales + row.sales,
        points_converted: totals.points_converted + row.points_converted,
        profit: totals.profit + row.profit,
      }),
      { sales: 0, points_converted: 0, profit: 0 },
    );
  }, [chartData]);

  const chartHasValues = chartData.some(
    (row) => row.sales > 0 || row.points_converted > 0 || row.profit !== 0,
  );

  const toggleSeries = (key: ChartSeriesKey) => {
    setVisibleSeries((current) => {
      const next = { ...current, [key]: !current[key] };
      if (!next.sales && !next.points_converted && !next.profit) return current;
      return next;
    });
  };

  const totalPages = useMemo(() => {
    const total = users.data?.meta.total ?? 0;
    const pageSize = users.data?.meta.limit ?? limit;
    return Math.max(1, Math.ceil(total / pageSize));
  }, [users.data, limit]);

  if (users.data && page > totalPages) {
    setPage(totalPages);
  }

  const profitTone = overview.data
    ? signedTone(overview.data.summary.profit)
    : "neutral";
  const overviewUpdating =
    overview.isFetching && !overview.isLoading && Boolean(overview.data);
  const usersUpdating =
    users.isFetching && !users.isLoading && Boolean(users.data);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-3xl font-bold tracking-tight">
            <span className="grid size-10 place-items-center rounded-2xl bg-slate-950 text-white shadow-sm">
              <LayoutDashboard className="size-5" />
            </span>
            ড্যাশবোর্ড
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">
            গেমগুলো কেমন চলছে, প্লেয়াররা কত কয়েন যোগ করেছে, আর কোম্পানি কত
            রেখেছে।
          </p>
          <DataFreshness asOf={overview.data?.data_as_of} catchingUp={overview.data?.data_catching_up} />
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
          <div className="flex items-col items-center gap-1.5">
            <div className="shrink-0 text-sm font-medium text-slate-700">
              যে সময়ের হিসাব দেখবেন
            </div>
            <div>
              <span className="hidden shrink-0 text-xs text-slate-500 lg:inline">
                {formatDisplayDate(from)} – {formatDisplayDate(to)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                size="sm"
                variant={activePreset === preset.id ? "default" : "outline"}
                className="h-7 rounded-full px-3 text-xs"
                onClick={() => applyPreset(preset.id)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Input
              id="analytics-from"
              type="date"
              aria-label="শুরুর তারিখ"
              className="h-8 w-38"
              value={draftFrom}
              onChange={(event) => {
                setDraftFrom(event.target.value);
                setActivePreset("custom");
              }}
            />
            <span className="text-xs text-slate-400">থেকে</span>
            <Input
              id="analytics-to"
              type="date"
              aria-label="শেষের তারিখ"
              className="h-8 w-38"
              value={draftTo}
              onChange={(event) => {
                setDraftTo(event.target.value);
                setActivePreset("custom");
              }}
            />
            <Button
              type="button"
              size="sm"
              className="h-8"
              onClick={() => applyDateRange()}
            >
              দেখান
            </Button>
          </div>
        </div>
      </div>

      {overview.isLoading && !overview.data ? (
        <OverviewSkeleton />
      ) : overview.isError && !overview.data ? (
        <ErrorState
          message={
            overview.error instanceof Error
              ? overview.error.message
              : "ড্যাশবোর্ডের সারাংশ লোড হয়নি। আবার চেষ্টা করুন।"
          }
          onRetry={() => overview.refetch()}
        />
      ) : overview.data ? (
        <div
          className={cn(
            "space-y-6 transition-opacity",
            overviewUpdating && "opacity-80",
          )}
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="সক্রিয় প্লেয়ার"
              value={String(overview.data.summary.human_players)}
              icon={Users}
              iconTone="accent"
            />
            <KpiCard
              title="হারছে এমন প্লেয়ার"
              value={String(overview.data.summary.human_losers)}
              icon={ArrowDownRight}
              tone="negative"
              iconTone="negative"
            />
            <KpiCard
              title="মোট বেট"
              value={overview.data.summary.sales}
              icon={TrendingUp}
              iconTone="neutral"
            />
            <KpiCard
              title="কোম্পানির লাভ"
              value={overview.data.summary.profit}
              icon={ArrowUpRight}
              tone={profitTone}
              iconTone={profitTone === "neutral" ? "positive" : profitTone}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <BreakdownCard
              title="যোগ হওয়া কয়েন"
              value={overview.data.summary.points_converted}
              caption="এই সময়ে জমা হয়েছে"
              rows={[
                {
                  label: "Top-ups",
                  value: formatInteger(overview.data.summary.deposit_count),
                },
                {
                  label: "তোলা হয়েছে",
                  value: formatInteger(overview.data.summary.withdrawals),
                },
              ]}
            />

            {overview.data.by_game.map((game) => (
              <BreakdownCard
                key={game.game_code}
                title={game.game_name}
                value={game.sales}
                caption="মোট বেট"
                rows={[
                  {
                    label: "লাভ",
                    value: formatInteger(game.profit),
                    tone: signedTone(game.profit),
                  },
                  {
                    label: "প্লেয়ারকে দেওয়া",
                    value: formatInteger(game.payout),
                  },
                ]}
              />
            ))}
          </div>

          <Card>
            <CardHeader className="gap-3">
              <div>
                <CardTitle>মাসভিত্তিক অবস্থা</CardTitle>
                <CardDescription className="mt-1">
                  শেষ ৬ মাস · বেট, যোগ হওয়া কয়েন আর কোম্পানির লাভ তুলনা করুন।
                </CardDescription>
                <div className="mt-3 flex flex-wrap gap-2">
                  {CHART_SERIES.map((series) => {
                    const active = visibleSeries[series.key];
                    return (
                      <Button
                        key={series.key}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        className="rounded-full"
                        onClick={() => toggleSeries(series.key)}
                      >
                        <span
                          className="size-2.5 rounded-full"
                          style={{
                            backgroundColor: active ? "#fff" : series.color,
                          }}
                        />
                        {series.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
              {chartHasValues ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <p className="text-xs text-slate-500">মোট বেট</p>
                    <p className="text-sm font-semibold tabular-nums text-slate-950">
                      {formatCompactAmount(Math.round(chartTotals.sales))}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <p className="text-xs text-slate-500">যোগ হওয়া কয়েন</p>
                    <p className="text-sm font-semibold tabular-nums text-slate-950">
                      {formatCompactAmount(
                        Math.round(chartTotals.points_converted),
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <p className="text-xs text-slate-500">
                      {chartTotals.profit < 0 ? "কোম্পানির লস" : "কোম্পানির লাভ"}
                    </p>
                    <p className={`text-sm font-semibold tabular-nums ${chartTotals.profit < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                      {formatCompactAmount(Math.round(chartTotals.profit))}
                    </p>
                  </div>
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="h-85">
              {chartOverview.isLoading ? (
                <Skeleton className="h-full w-full rounded-xl" />
              ) : chartOverview.isError ? (
                <ErrorState
                  message={
                    chartOverview.error instanceof Error
                      ? chartOverview.error.message
                      : "মাসিক চার্ট লোড হয়নি। আবার চেষ্টা করুন।"
                  }
                  onRetry={() => chartOverview.refetch()}
                />
              ) : !chartHasValues ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500">
                  <TrendingUp className="size-5 text-slate-400" />
                  শেষ ৬ মাসের কোনো তথ্য এখনো নেই।
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e2e8f0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine y={0} stroke="#94a3b8" />
                    <YAxis
                      tickFormatter={formatAxisTick}
                      tick={{ fontSize: 12, fill: "#64748b" }}
                      width={64}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        formatInteger(String(value ?? 0)),
                        name === "profit" && Number(value) < 0
                          ? "কোম্পানির লস"
                          : CHART_SERIES.find((series) => series.key === name)
                              ?.label ?? String(name),
                      ]}
                      labelFormatter={(label) => String(label)}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#e2e8f0",
                        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
                      }}
                    />
                    <Legend
                      formatter={(value) => (
                        <span className="text-slate-600">
                          {CHART_SERIES.find((series) => series.key === value)
                            ?.label ?? value}
                        </span>
                      )}
                    />
                    {visibleSeries.sales ? (
                      <Bar
                        dataKey="sales"
                        name="sales"
                        fill="#0f172a"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    ) : null}
                    {visibleSeries.points_converted ? (
                      <Bar
                        dataKey="points_converted"
                        name="points_converted"
                        fill="#0ea5e9"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    ) : null}
                    {visibleSeries.profit ? (
                      <Bar
                        dataKey="profit"
                        name="profit"
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      >
                        {/* Loss months go below zero in red; profit months stay green. */}
                        {chartData.map((row) => (
                          <Cell
                            key={row.label}
                            fill={Number(row.profit) < 0 ? "#e11d48" : "#10b981"}
                          />
                        ))}
                      </Bar>
                    ) : null}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader className="gap-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>প্লেয়ারদের ফলাফল</CardTitle>
              <CardDescription className="mt-1">
                কে জিতেছে বা হেরেছে দেখুন। কোনো প্লেয়ারে ক্লিক করলে তার বেট দেখা যাবে।
              </CardDescription>
            </div>
            {usersUpdating ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Loader2 className="size-3 animate-spin" />
                রিফ্রেশ হচ্ছে…
              </span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="h-9 pl-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="নাম, ইমেইল বা প্লেয়ার আইডি দিয়ে খুঁজুন"
              />
            </div>
            <Select
              value={appId}
              onValueChange={(value) => {
                setAppId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-44">
                <SelectValue placeholder="সব অ্যাপ" />
              </SelectTrigger>
              <SelectContent position="popper" className="z-100">
                <SelectItem value="all">সব অ্যাপ</SelectItem>
                {(apps.data || []).map((app) => (
                  <SelectItem key={app.id} value={app.id}>
                    {app.app_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(value) => {
                setSort(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-40">
                <SelectValue placeholder="সাজান" />
              </SelectTrigger>
              <SelectContent position="popper" className="z-100">
                <SelectItem value="company_profit">কোম্পানির লাভ</SelectItem>
                <SelectItem value="lost">প্লেয়ার হেরেছে</SelectItem>
                <SelectItem value="won">প্লেয়ার জিতেছে</SelectItem>
                <SelectItem value="coins_added">যোগ হওয়া কয়েন</SelectItem>
                <SelectItem value="net_result">প্লেয়ারের নিট</SelectItem>
                <SelectItem value="balance">ব্যালান্স</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sortDir}
              onValueChange={(value) => {
                setSortDir(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-36">
                <SelectValue placeholder="ক্রম" />
              </SelectTrigger>
              <SelectContent position="popper" className="z-100">
                <SelectItem value="desc">বড় থেকে ছোট</SelectItem>
                <SelectItem value="asc">ছোট থেকে বড়</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={String(limit)}
              onValueChange={(value) => {
                setLimit(Number(value));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-fit">
                <SelectValue placeholder="প্রতি পেজে" />
              </SelectTrigger>
              <SelectContent position="popper" className="z-100">
                <SelectItem value="10">১০টি / পেজ</SelectItem>
                <SelectItem value="20">২০টি / পেজ</SelectItem>
                <SelectItem value="50">৫০টি / পেজ</SelectItem>
                <SelectItem value="100">১০০টি / পেজ</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {users.isLoading && !users.data ? (
            <UsersTableSkeleton />
          ) : users.isError && !users.data ? (
            <ErrorState
              message={
                users.error instanceof Error
                  ? users.error.message
                  : "প্লেয়ারদের তালিকা লোড হয়নি। আবার চেষ্টা করুন।"
              }
              onRetry={() => users.refetch()}
            />
          ) : (
            <div
              className={cn(
                "space-y-4 transition-opacity",
                usersUpdating && "opacity-80",
              )}
            >
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                      <TableHead>প্লেয়ার</TableHead>
                      <TableHead>অ্যাপ</TableHead>
                      <TableHead className="text-right">যোগ হওয়া কয়েন</TableHead>
                      <TableHead className="text-right">জিতেছে</TableHead>
                      <TableHead className="text-right">কোম্পানির লাভ</TableHead>
                      <TableHead className="text-right">মোট বেট</TableHead>
                      <TableHead className="text-right">প্লেয়ারের নিট</TableHead>
                      <TableHead className="text-right">ব্যালান্স</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(users.data?.data ?? []).map((row: AnalyticsUserRow) => {
                      const net = BigInt(row.net_result);
                      const companyProfit = BigInt(row.company_profit);
                      return (
                        <TableRow
                          key={row.platform_user_id}
                          className="cursor-pointer"
                          onClick={() => {
                            setSelectedUserId(row.platform_user_id);
                            setDetailPage(1);
                          }}
                        >
                          <TableCell>
                            <div>
                              <p className="font-medium text-slate-950">
                                {row.display_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.email}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400">
                                {row.external_user_id}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{row.app_name}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatInteger(row.coins_added)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-emerald-600">
                            <span className="inline-flex items-center justify-end gap-1">
                              <ArrowUpRight className="size-3.5" />
                              {formatInteger(row.won)}
                            </span>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-medium tabular-nums",
                              toneClass(signedTone(companyProfit)),
                            )}
                          >
                            {formatInteger(row.company_profit)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInteger(row.bet_total)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-medium tabular-nums",
                              toneClass(signedTone(net)),
                            )}
                          >
                            {formatInteger(row.net_result)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInteger(row.balance)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {(users.data?.data ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="py-10 text-center text-sm text-slate-500"
                        >
                          {debounced || appId !== "all"
                            ? "এই সময়ে এই ফিল্টারে কোনো প্লেয়ার নেই।"
                            : "এই সময়ে কোনো প্লেয়ার বেট করেনি।"}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500">
                  {(() => {
                    const currentPage = users.data?.meta.page ?? page;
                    const pageSize = users.data?.meta.limit ?? limit;
                    const rowCount = users.data?.data.length ?? 0;
                    const total = users.data?.meta.total ?? 0;
                    const start =
                      rowCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
                    const end = (currentPage - 1) * pageSize + rowCount;
                    return (
                      <>
                        Showing {start}–{end} of {formatInteger(total)} players
                        · page {currentPage} / {totalPages}
                      </>
                    );
                  })()}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                  >
                    আগের
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() =>
                      setPage((current) => Math.min(totalPages, current + 1))
                    }
                  >
                    পরের
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Sheet
        open={Boolean(selectedUserId)}
        onOpenChange={(open) => {
          if (!open) setSelectedUserId(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>
              {userDetail.data?.user.display_name ?? "প্লেয়ারের বিস্তারিত"}
            </SheetTitle>
            <SheetDescription>
              {userDetail.data
                ? `${userDetail.data.user.email} · ${userDetail.data.user.app_name}`
                : "প্লেয়ারের বেটের ইতিহাস লোড হচ্ছে…"}
            </SheetDescription>
          </SheetHeader>

          {userDetail.isLoading && !userDetail.data ? (
            <UserDetailSkeleton />
          ) : userDetail.isError && !userDetail.data ? (
            <div className="mt-6">
              <ErrorState
                message={
                  userDetail.error instanceof Error
                    ? userDetail.error.message
                    : "এই প্লেয়ারের তথ্য লোড হয়নি। আবার চেষ্টা করুন।"
                }
                onRetry={() => userDetail.refetch()}
              />
            </div>
          ) : userDetail.data ? (
            <div
              className={cn(
                "mt-6 space-y-6 transition-opacity",
                userDetail.isFetching && !userDetail.isLoading && "opacity-80",
              )}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    ব্যালান্স
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatInteger(userDetail.data.summary.balance)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    কোম্পানির লাভ
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-lg font-semibold tabular-nums",
                      toneClass(
                        signedTone(userDetail.data.summary.company_profit),
                      ),
                    )}
                  >
                    {formatInteger(userDetail.data.summary.company_profit)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    যোগ হওয়া কয়েন
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatInteger(userDetail.data.summary.coins_added)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                    জিতেছে / মোট বেট
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatInteger(userDetail.data.summary.won)} /{" "}
                    {formatInteger(userDetail.data.summary.bet_total)}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium text-slate-700">
                  খেলা গেম
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {userDetail.data.by_game.map((game) => (
                    <div
                      key={game.game_code}
                      className="rounded-xl border border-slate-200 p-3 text-sm"
                    >
                      <p className="font-medium">{game.game_name}</p>
                      <p className="mt-1 text-slate-500">
                        {game.bet_count} bets · stake{" "}
                        {formatInteger(game.bet_total)}
                      </p>
                      <p className="text-slate-500">
                        Payouts {formatInteger(game.payout_total)} · house{" "}
                        <span
                          className={toneClass(signedTone(game.company_profit))}
                        >
                          {formatInteger(game.company_profit)}
                        </span>
                      </p>
                    </div>
                  ))}
                  {userDetail.data.by_game.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      এই সময়ে কোনো বেট নেই।
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-slate-700">
                    সাম্প্রতিক বেট
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formatInteger(userDetail.data.game_records.total)} bets
                  </p>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead>কখন</TableHead>
                        <TableHead>গেম</TableHead>
                        <TableHead>বাছাই</TableHead>
                        <TableHead className="text-right">বেট</TableHead>
                        <TableHead>ফলাফল</TableHead>
                        <TableHead className="text-right">পেআউট</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {userDetail.data.game_records.items.map((record) => (
                        <TableRow key={`${record.game_code}-${record.bet_id}`}>
                          <TableCell className="whitespace-nowrap text-xs text-slate-500">
                            {new Date(record.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-sm">
                            {record.game_name}
                          </TableCell>
                          <TableCell className="text-sm">
                            {record.option_name}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInteger(record.amount)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                record.outcome === "win"
                                  ? "default"
                                  : record.outcome === "loss"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {record.outcome ?? "pending"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInteger(record.payout_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {userDetail.data.game_records.items.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="py-6 text-center text-sm text-slate-500"
                          >
                            এই সময়ে কোনো বেট পাওয়া যায়নি।
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={detailPage <= 1 || userDetail.isFetching}
                    onClick={() =>
                      setDetailPage((current) => Math.max(1, current - 1))
                    }
                  >
                    আগের
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      detailPage * (userDetail.data.game_records.limit || 50) >=
                        userDetail.data.game_records.total ||
                      userDetail.isFetching
                    }
                    onClick={() => setDetailPage((current) => current + 1)}
                  >
                    পরের
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const FRESHNESS_TIME = new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" });

/** Dashboard figures come from rollups refreshed every ~15s with a 1-minute settle delay. */
function DataFreshness({ asOf, catchingUp }: { asOf?: string | null; catchingUp?: boolean }) {
  if (catchingUp) {
    return (
      <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
        পুরোনো ডেটার হিসাব তৈরি হচ্ছে{asOf ? ` (এখন পর্যন্ত ${FRESHNESS_TIME.format(new Date(asOf))} পর্যন্ত)` : ""} — কিছুক্ষণ পর সব সংখ্যা পূর্ণ হবে। ব্যাকএন্ড worker চালু আছে কিনা নিশ্চিত করুন।
      </p>
    );
  }
  if (!asOf) return null;
  return (
    <p className="mt-2 text-xs text-slate-400">
      তথ্য হালনাগাদ: {FRESHNESS_TIME.format(new Date(asOf))} পর্যন্ত (প্রায় ১ মিনিট পর পর আপডেট হয়)
    </p>
  );
}
