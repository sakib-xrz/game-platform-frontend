"use client";

import { gameNameBn } from "@/lib/house-profit-labels";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Coins, CopyId, EmptyState, LedgerEquation, ProfitLoss, ResponsiveTable, SkeletonBlock } from "@/components/admin/ui";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { PlayerWinTargetCard } from "@/components/admin/win-target";
import { adminClient } from "@/lib/admin-client";
import { formatCount, formatDateTime } from "@/lib/admin-format";
import type { AnalyticsUserRow } from "@/types/admin";
import { periodLabel, periodQuery, type Period } from "./period";

const OUTCOME_BN: Record<string, string> = { win: "জিতেছে", loss: "হেরেছে", refunded: "ফেরত" };

/** One player's betting story for the period, from the company's side. */
export function PlayerDetailSheet({ player, period, onClose }: { player: AnalyticsUserRow | null; period: Period; onClose: () => void }) {
  const canPurge = hasAdminPermission(useAdminIdentity().role, "data.purge");
  const [page, setPage] = useState(1);
  const userId = player?.platform_user_id ?? "";
  const detail = useQuery({
    queryKey: ["admin", "analytics", "user", userId, period.from, period.to, page],
    queryFn: () => adminClient.analyticsUserDetail(userId, periodQuery(period, { page: String(page), limit: "20" })),
    enabled: Boolean(userId),
    placeholderData: keepPreviousData,
  });
  const data = detail.data;
  const pages = data ? Math.max(1, Math.ceil(data.game_records.total / 20)) : 1;

  return (
    <Sheet open={Boolean(player)} onOpenChange={(open) => { if (!open) { onClose(); setPage(1); } }}>
      <SheetContent side="right" className="admin-console w-full gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <SheetHeader className="border-b border-line px-5 py-4">
          <SheetTitle className="pr-8 text-lg text-navy">{player?.display_name || player?.external_user_id}</SheetTitle>
          <SheetDescription className="text-muted">{player?.app_name} · আইডি {player?.external_user_id} · {periodLabel(period)}</SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-5 py-5">
          {detail.isError && <AdminErrorAlert error={detail.error} onRetry={() => void detail.refetch()} compact />}
          {!data ? (
            <SkeletonBlock className="h-40 w-full" />
          ) : (
            <>
              <LedgerEquation
                terms={[
                  { label: "প্লেয়ার বেট করেছে", value: data.summary.bet_total },
                  { label: "জিতেছে", value: data.summary.won, op: "−" },
                  { label: "ফেরত পেয়েছে", value: data.summary.refunded, op: "−" },
                ]}
                resultLabel="এই প্লেয়ার থেকে কোম্পানির লাভ"
                result={data.summary.company_profit}
                caption={`বর্তমান ব্যালান্স ${formatCount(data.summary.balance)} কয়েন · এই সময়ে এনেছে ${formatCount(data.summary.coins_added)} কয়েন`}
              />

              {player && (
                <PlayerWinTargetCard
                  userId={player.platform_user_id}
                  playerName={player.display_name || player.external_user_id}
                  lost={data.summary.company_profit}
                />
              )}

              {data.by_game.length > 0 && (
                <div>
                  <h3 className="mb-2 font-semibold">গেম অনুযায়ী</h3>
                  <ResponsiveTable
                    rows={data.by_game}
                    rowKey={(row) => row.game_code}
                    columns={[
                      { key: "game", header: "গেম", primary: true, cell: (row) => gameNameBn(row.game_code, row.game_name) },
                      { key: "count", header: "বেট সংখ্যা", align: "right", cell: (row) => formatCount(row.bet_count) },
                      { key: "bet", header: "বেট", align: "right", cell: (row) => <Coins value={row.bet_total} /> },
                      { key: "profit", header: "কোম্পানির লাভ/লস", align: "right", cell: (row) => <ProfitLoss value={row.company_profit} /> },
                    ]}
                  />
                </div>
              )}

              <div>
                <h3 className="mb-2 font-semibold">সাম্প্রতিক বেট</h3>
                <ResponsiveTable
                  rows={data.game_records.items}
                  rowKey={(row) => row.bet_id}
                  empty={<EmptyState title="এই সময়ে কোনো বেট নেই" />}
                  columns={[
                    { key: "when", header: "কখন", primary: true, cell: (row) => <span className="text-sm">{formatDateTime(row.created_at)} · {gameNameBn(row.game_code, row.game_name)}</span> },
                    { key: "pick", header: "বাছাই", cell: (row) => row.option_name },
                    { key: "bet", header: "বেট", align: "right", cell: (row) => <Coins value={row.amount} short={false} /> },
                    { key: "result", header: "ফলাফল", cell: (row) => (row.outcome ? OUTCOME_BN[row.outcome] ?? row.outcome : "চলছে") },
                    { key: "payout", header: "পেয়েছে", align: "right", cell: (row) => <Coins value={row.payout_amount} short={false} /> },
                    {
                      key: "ids",
                      header: "আইডি",
                      cell: (row) => (
                        <span className="flex flex-wrap items-center gap-1">
                          <CopyId id={row.bet_id} label="বেট" />
                          <CopyId id={row.round_id} label="রাউন্ড" />
                          {canPurge && (
                            <Link href={`/admin/data-purge?kind=bet&id=${encodeURIComponent(row.bet_id)}`} onClick={(event) => event.stopPropagation()} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-loss hover:bg-loss-soft" aria-label="এই বেট মুছুন">
                              <Trash2 className="size-3" /> মুছুন
                            </Link>
                          )}
                        </span>
                      ),
                    },
                  ]}
                />
                {data.game_records.total > 20 && (
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span className="text-muted">পেজ {page} / {pages}</span>
                    <span className="flex gap-2">
                      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-9 rounded-lg border border-line px-3 disabled:opacity-40">আগের</button>
                      <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="h-9 rounded-lg border border-line px-3 disabled:opacity-40">পরের</button>
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
