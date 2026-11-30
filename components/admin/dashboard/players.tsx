"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { Coins, EmptyState, ProfitLoss, ResponsiveTable, Section } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { formatCount } from "@/lib/admin-format";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import type { AnalyticsUserRow } from "@/types/admin";
import { periodQuery, type Period } from "./period";
import { PlayerDetailSheet } from "./player-detail";

const SORTS = [
  { value: "company_profit", label: "কোম্পানির লাভ (প্লেয়ারের কাছ থেকে)" },
  { value: "lost", label: "প্লেয়ার কত হেরেছে" },
  { value: "won", label: "প্লেয়ার কত জিতেছে" },
  { value: "coins_added", label: "কত কয়েন এনেছে" },
  { value: "balance", label: "বর্তমান ব্যালান্স" },
];

/** Who played in the period, and what each player meant for the company. */
export function PlayersSection({ period }: { period: Period }) {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [appId, setAppId] = useState("all");
  const [sort, setSort] = useState("company_profit");
  const [direction, setDirection] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AnalyticsUserRow | null>(null);
  const limit = 20;

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  // The app filter needs platform.user.read; without it the filter is simply not shown.
  const canFilterApps = hasAdminPermission(useAdminIdentity().role, "platform.user.read");
  const apps = useQuery({ queryKey: ["admin", "platform-users", "apps"], queryFn: adminClient.platformUserApps, staleTime: 5 * 60_000, enabled: canFilterApps });
  const query = periodQuery(period, {
    page: String(page),
    limit: String(limit),
    sort,
    sort_dir: direction,
    players_only: "true",
    ...(debounced ? { search: debounced } : {}),
    ...(appId !== "all" ? { platform_app_id: appId } : {}),
  });
  const users = useQuery({ queryKey: ["admin", "analytics", "users", query], queryFn: () => adminClient.analyticsUsers(query), placeholderData: keepPreviousData });
  const total = users.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <Section title="প্লেয়ারদের ফলাফল" description="কে কত খেলেছে, জিতেছে বা হেরেছে। কোনো প্লেয়ারে চাপলে তার সব বেট দেখা যাবে।">
      <div className={canFilterApps ? "mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_260px_auto]" : "mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_260px_auto]"}>
        <label className="relative">
          <span className="sr-only">প্লেয়ার খুঁজুন</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="নাম, ইমেইল বা প্লেয়ার আইডি"
            className="h-11 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px]"
          />
        </label>
        {canFilterApps && <AdminSelect
          label="অ্যাপ"
          value={appId}
          onValueChange={(value) => { setAppId(value); setPage(1); }}
          options={[{ value: "all", label: "সব অ্যাপ" }, ...(apps.data ?? []).map((app) => ({ value: app.id, label: app.app_name }))]}
        />}
        <AdminSelect label="সাজান" value={sort} onValueChange={(value) => { setSort(value); setPage(1); }} options={SORTS} />
        <AdminSelect
          label="ক্রম"
          value={direction}
          onValueChange={(value) => { setDirection(value as "desc" | "asc"); setPage(1); }}
          options={[{ value: "desc", label: "বড় থেকে ছোট" }, { value: "asc", label: "ছোট থেকে বড়" }]}
        />
      </div>

      {users.isError && !users.data ? (
        <AdminErrorAlert error={users.error} onRetry={() => void users.refetch()} compact />
      ) : (
        <div aria-busy={users.isFetching} className={users.isFetching ? "opacity-70 transition-opacity" : undefined}>
          <ResponsiveTable
            caption="প্লেয়ারদের তালিকা"
            rows={users.data?.data ?? []}
            rowKey={(row) => row.platform_user_id}
            loading={users.isLoading}
            onRowClick={setSelected}
            selectedKey={selected?.platform_user_id}
            empty={
              <EmptyState
                title={debounced || appId !== "all" ? "এই খোঁজে কোনো প্লেয়ার নেই" : "এই সময়ে কোনো প্লেয়ার বেট করেনি"}
                description={debounced || appId !== "all" ? "অন্য নাম লিখে বা “সব অ্যাপ” বেছে আবার দেখুন।" : "অন্য সময় বেছে দেখুন।"}
              />
            }
            columns={[
              {
                key: "player",
                header: "প্লেয়ার",
                primary: true,
                cell: (row) => (
                  <span className="block min-w-0">
                    <span className="block truncate font-medium">{row.display_name || row.external_user_id}</span>
                    <span className="block truncate text-xs text-muted">{row.app_name} · {row.external_user_id}</span>
                  </span>
                ),
              },
              { key: "bet", header: "বেট", align: "right", cell: (row) => <Coins value={row.bet_total} /> },
              { key: "won", header: "জিতেছে", align: "right", cell: (row) => <Coins value={row.won} /> },
              { key: "company", header: "কোম্পানির লাভ/লস", align: "right", cell: (row) => <ProfitLoss value={row.company_profit} /> },
              { key: "added", header: "কয়েন এনেছে", align: "right", hideOnMobile: true, cell: (row) => <Coins value={row.coins_added} /> },
              { key: "balance", header: "ব্যালান্স", align: "right", cell: (row) => <Coins value={row.balance} /> },
            ]}
          />
        </div>
      )}

      {total > 0 && (
        <nav aria-label="পেজ" className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">মোট {formatCount(total)} জন · পেজ {page} / {pages}</span>
          <span className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="flex h-9 items-center gap-1 rounded-lg border border-line bg-white px-3 disabled:opacity-40">
              <ChevronLeft className="size-4" /> আগের
            </button>
            <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="flex h-9 items-center gap-1 rounded-lg border border-line bg-white px-3 disabled:opacity-40">
              পরের <ChevronRight className="size-4" />
            </button>
          </span>
        </nav>
      )}

      <PlayerDetailSheet player={selected} period={period} onClose={() => setSelected(null)} />
    </Section>
  );
}
