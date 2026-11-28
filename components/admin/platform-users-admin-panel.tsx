"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Copy, Search } from "lucide-react";
import { toast } from "sonner";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, PageHeader, ResponsiveTable, Section, SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { formatCoins, formatCount, formatDateTime, formatRelative } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { PlatformUserRecord } from "@/types/admin";

const copy = (text: string) => {
  void navigator.clipboard?.writeText(text);
  toast.success("কপি হয়েছে");
};

function UserDetail({ user, onClose }: { user: PlatformUserRecord | null; onClose: () => void }) {
  const ledger = useQuery({
    queryKey: ["admin", "platform-users", "ledger", user?.id],
    queryFn: () => adminClient.platformUserLedger(user!.id, "?page=1&limit=100"),
    enabled: Boolean(user?.id),
  });
  return (
    <Sheet open={Boolean(user)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="admin-console w-full gap-0 overflow-y-auto p-0 sm:max-w-lg">
        {user && (
          <>
            <SheetHeader className="border-b border-line px-5 py-4">
              <SheetTitle className="pr-8 text-lg text-navy">{user.display_name || user.external_user_id}</SheetTitle>
              <SheetDescription className="text-muted">{user.app_name} · {user.status === "active" ? "সক্রিয়" : "নিষ্ক্রিয়"}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-5 py-5">
              <div className="rounded-xl bg-navy p-4 text-white">
                <p className="text-sm text-white/70">বর্তমান ব্যালান্স</p>
                <p className="text-3xl font-bold">{formatCoins(user.balance)} <span className="text-base font-normal text-white/60">কয়েন</span></p>
              </div>
              <dl className="space-y-2 text-sm">
                {[
                  ["হোস্ট অ্যাপের আইডি", user.external_user_id],
                  ["গেমের ভেতরের আইডি", user.id],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{label}</dt>
                    <dd className="flex min-w-0 items-center gap-1">
                      <code className="truncate rounded bg-paper px-1.5 py-0.5 text-xs">{value}</code>
                      <button type="button" onClick={() => copy(value!)} aria-label={`${label} কপি করুন`} className="grid size-7 place-items-center rounded hover:bg-paper"><Copy className="size-3.5" /></button>
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3"><dt className="text-muted">ইমেইল</dt><dd className="truncate">{user.email || "—"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">প্রথম এসেছে</dt><dd>{formatDateTime(user.created_at)}</dd></div>
              </dl>
              <div>
                <h3 className="mb-1 font-semibold">কয়েন আসা-যাওয়া</h3>
                <p className="mb-3 text-sm text-muted">হোস্ট অ্যাপ থেকে গেমে কয়েন আনা (জমা) আর গেম থেকে ফিরিয়ে নেওয়া (তোলা)।</p>
                {ledger.isError && <AdminErrorAlert error={ledger.error} onRetry={() => void ledger.refetch()} compact />}
                {ledger.isLoading && <SkeletonBlock className="h-32 w-full" />}
                {ledger.data && ledger.data.data.length === 0 && <EmptyState title="এখনো কোনো লেনদেন নেই" />}
                <ul className="space-y-2">
                  {(ledger.data?.data ?? []).map((entry) => {
                    const deposit = entry.type === "deposit";
                    return (
                      <li key={entry.id} className="rounded-xl border border-line p-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="flex items-center gap-2">
                            {deposit ? <ArrowDownLeft className="size-4 text-ledger" /> : <ArrowUpRight className="size-4 text-coin" />}
                            <span>
                              <span className="block font-medium">{deposit ? "জমা (গেমে এনেছে)" : "তোলা (ফিরিয়ে নিয়েছে)"}</span>
                              <span className="block text-xs text-muted">{formatDateTime(entry.created_at)}</span>
                            </span>
                          </span>
                          <span className={cn("font-semibold", deposit ? "text-ledger" : "text-coin")}>{deposit ? "+" : "−"}{formatCoins(entry.amount)}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted">ব্যালান্স {formatCoins(entry.balance_before)} → {formatCoins(entry.balance_after)}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function PlatformUsersAdminPanel() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [appId, setAppId] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PlatformUserRecord | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (debounced) params.set("search", debounced);
  if (appId !== "all") params.set("platform_app_id", appId);
  const users = useQuery({ queryKey: ["admin", "platform-users", params.toString()], queryFn: () => adminClient.platformUsers(`?${params.toString()}`), placeholderData: keepPreviousData });
  const apps = useQuery({ queryKey: ["admin", "platform-users", "apps"], queryFn: adminClient.platformUserApps, staleTime: 5 * 60_000 });
  const total = users.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 20));

  return (
    <div>
      <PageHeader title="প্ল্যাটফর্ম ইউজার" description="হোস্ট অ্যাপ থেকে আসা প্লেয়াররা — তাদের ব্যালান্স আর কয়েন আসা-যাওয়ার ইতিহাস।" />
      <Section>
        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
          <label className="relative">
            <span className="sr-only">ইউজার খুঁজুন</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="নাম, ইমেইল বা হোস্ট অ্যাপের আইডি" className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px]" />
          </label>
          <AdminSelect label="অ্যাপ" value={appId} onValueChange={(value) => { setAppId(value); setPage(1); }} options={[{ value: "all", label: "সব অ্যাপ" }, ...(apps.data ?? []).map((app) => ({ value: app.id, label: app.app_name }))]} />
        </div>
        {users.isError && !users.data && <AdminErrorAlert error={users.error} onRetry={() => void users.refetch()} compact />}
        <ResponsiveTable
          rows={users.data?.data ?? []}
          rowKey={(row) => row.id}
          onRowClick={setSelected}
          selectedKey={selected?.id}
          empty={users.isLoading ? <SkeletonBlock className="h-40 w-full" /> : <EmptyState title="কোনো ইউজার পাওয়া যায়নি" description={debounced ? "অন্য নাম বা আইডি দিয়ে খুঁজুন।" : "হোস্ট অ্যাপ থেকে কেউ এখনো গেমে আসেনি।"} />}
          columns={[
            {
              key: "user",
              header: "ইউজার",
              primary: true,
              cell: (row) => (
                <span className="block min-w-0">
                  <span className="block truncate font-medium">{row.display_name || row.external_user_id}</span>
                  <span className="block truncate text-xs text-muted">{row.email || row.external_user_id}</span>
                </span>
              ),
            },
            { key: "app", header: "অ্যাপ", cell: (row) => row.app_name },
            { key: "balance", header: "ব্যালান্স", align: "right", cell: (row) => <span className="font-semibold">{formatCoins(row.balance)}</span> },
            { key: "status", header: "অবস্থা", cell: (row) => <span className={cn("rounded-full px-2 py-0.5 text-sm", row.status === "active" ? "bg-ledger-soft text-ledger" : "bg-paper text-muted")}>{row.status === "active" ? "সক্রিয়" : "নিষ্ক্রিয়"}</span> },
            { key: "updated", header: "শেষ পরিবর্তন", hideOnMobile: true, cell: (row) => <span className="text-sm text-muted">{formatRelative(row.updated_at)}</span> },
          ]}
        />
        {total > 20 && (
          <nav aria-label="পেজ" className="mt-4 flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">মোট {formatCount(total)} জন · পেজ {page} / {pages}</span>
            <span className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="flex h-9 items-center gap-1 rounded-lg border border-line bg-white px-3 disabled:opacity-40"><ChevronLeft className="size-4" /> আগের</button>
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="flex h-9 items-center gap-1 rounded-lg border border-line bg-white px-3 disabled:opacity-40">পরের <ChevronRight className="size-4" /></button>
            </span>
          </nav>
        )}
      </Section>
      <UserDetail user={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
