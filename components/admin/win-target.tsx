"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Loader2, Square } from "lucide-react";
import { toast } from "sonner";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { AdminErrorAlert, AdminSelect, ConfirmDialog } from "@/components/admin/admin-ui";
import { EmptyState, ResponsiveTable, Section } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCount, formatRelative } from "@/lib/admin-format";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { cn } from "@/lib/utils";
import type { PlayerWinTarget, WinTargetGame } from "@/types/admin";

const GAME_OPTIONS: Array<{ value: WinTargetGame; label: string }> = [
  { value: "all", label: "সব গেমে" },
  { value: "greedy", label: GAME_NAMES_BN.greedy },
  { value: "greedy-classic", label: GAME_NAMES_BN["greedy-classic"] },
  { value: "lucky-77", label: GAME_NAMES_BN["lucky-77"] },
  { value: "teen-patti", label: GAME_NAMES_BN["teen-patti"] },
];

const SPEEDS = [
  { value: "90", label: "দ্রুত — প্রায় প্রতি রাউন্ডে জিতবে" },
  { value: "70", label: "স্বাভাবিক — বেশিরভাগ রাউন্ডে জিতবে" },
  { value: "40", label: "ধীরে — মাঝে মাঝে জিতবে, চোখে কম পড়বে" },
];

const gameLabel = (code: string) => GAME_OPTIONS.find((option) => option.value === code)?.label ?? code;
const STATUS_BN: Record<PlayerWinTarget["status"], string> = { active: "চলছে", completed: "পূরণ হয়েছে", cancelled: "বন্ধ করা হয়েছে" };

/** Progress bar: net coins won so far against the target. */
function Progress({ target }: { target: PlayerWinTarget }) {
  const goal = BigInt(target.target_coins);
  const won = BigInt(target.won_coins);
  const pct = goal > 0n && won > 0n ? Math.min(100, Number((won * 100n) / goal)) : 0;
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-ledger" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 flex flex-wrap justify-between gap-x-3 text-sm">
        <span>
          জিতেছে <span className={cn("font-semibold", won < 0n ? "text-loss" : "text-ledger")}>{formatCount(target.won_coins)}</span> / {formatCount(target.target_coins)}
        </span>
        <span className="text-muted">বাকি {formatCount(target.remaining)} · {target.rounds_won}/{target.rounds_played} রাউন্ডে জিতেছে</span>
      </p>
    </div>
  );
}

function useStop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminClient.winTargets.cancel,
    onSuccess: async () => {
      toast.success("জেতানো বন্ধ করা হয়েছে");
      await queryClient.invalidateQueries({ queryKey: ["admin", "win-targets"] });
    },
    onError: (error) => notifyAdminError(error, "বন্ধ করা যায়নি"),
  });
}

/**
 * Player panel card: shows the running target with progress, or a short form
 * to start one. `lost` (coins the player lost in the shown period) prefills the amount.
 */
export function PlayerWinTargetCard({ userId, playerName, lost }: { userId: string; playerName: string; lost?: string }) {
  const canManage = hasAdminPermission(useAdminIdentity().role, "house_profit.manage");
  const queryClient = useQueryClient();
  const targets = useQuery({ queryKey: ["admin", "win-targets", "user", userId], queryFn: () => adminClient.winTargets.forUser(userId), refetchInterval: 15_000 });
  const active = targets.data?.find((target) => target.status === "active");
  const last = targets.data?.find((target) => target.status !== "active");
  const suggested = lost && BigInt(lost) > 0n ? lost : "";

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(suggested);
  const [game, setGame] = useState<WinTargetGame>("all");
  const [speed, setSpeed] = useState("70");
  const [reason, setReason] = useState("");
  const stop = useStop();
  const start = useMutation({
    mutationFn: () => adminClient.winTargets.create({ user_id: userId, target_coins: amount, game_code: game, win_chance_pct: Number(speed), reason: reason.trim() }),
    onSuccess: async () => {
      toast.success("জেতানো শুরু হয়েছে", { description: `${playerName} পরের রাউন্ডগুলো থেকে মোট ${formatCount(amount)} কয়েন জিতবে।` });
      setOpen(false);
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["admin", "win-targets"] });
    },
    onError: (error) => notifyAdminError(error, "শুরু করা যায়নি"),
  });
  const valid = /^[1-9]\d*$/.test(amount) && reason.trim().length >= 3;

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><Gift className="size-4 text-coin" /> জেতানোর লক্ষ্য</h3>
          <p className="text-sm text-muted">প্লেয়ারকে পরের রাউন্ডগুলোতে নির্দিষ্ট পরিমাণ কয়েন জিতিয়ে দিন।</p>
        </div>
        {canManage && !active && !open && (
          <button type="button" onClick={() => { setAmount(suggested); setOpen(true); }} className="h-9 shrink-0 rounded-lg bg-navy px-3 text-sm font-medium text-white">
            জেতানো শুরু করুন
          </button>
        )}
      </div>

      {targets.isError && <AdminErrorAlert error={targets.error} onRetry={() => void targets.refetch()} compact />}

      {active && (
        <div className="mt-3 space-y-3">
          <p className="text-sm">{gameLabel(active.game_code)} · গতি {active.win_chance_pct}% · {formatRelative(active.created_at)} শুরু{active.created_by && ` (${active.created_by})`}</p>
          <Progress target={active} />
          {canManage && (
            <ConfirmDialog
              title="জেতানো বন্ধ করবেন?"
              description="এরপর থেকে এই প্লেয়ার আবার স্বাভাবিক নিয়মে খেলবে। এ পর্যন্ত যা জিতেছে তা থাকবে।"
              confirmLabel="বন্ধ করুন"
              destructive
              onConfirm={() => stop.mutateAsync(active.id).catch(() => undefined)}
              trigger={<button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"><Square className="size-3.5" /> বন্ধ করুন</button>}
            />
          )}
        </div>
      )}

      {!active && last && !open && (
        <p className="mt-3 text-sm text-muted">শেষ লক্ষ্য: {formatCount(last.target_coins)} কয়েন — {STATUS_BN[last.status]} (জিতেছে {formatCount(last.won_coins)})</p>
      )}

      {open && !active && (
        <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); if (valid) start.mutate(); }}>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">কত কয়েন জেতাবেন (নিট লাভ)</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="যেমন 90000" className="h-11 w-full rounded-lg border border-line px-3 text-base" />
            <span className="mt-1 block text-xs text-muted">
              {amount && /^[1-9]\d*$/.test(amount) ? `= ${formatCount(amount)} কয়েন। ` : ""}বেটের কয়েন বাদ দিয়ে যা লাভ হবে। লক্ষ্য পূরণ হলে নিজে থেকেই বন্ধ হবে।
              {suggested && ` এই সময়ে হেরেছে ${formatCount(suggested)}।`}
            </span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-sm font-medium">কোন গেমে</p>
              <AdminSelect label="কোন গেমে" value={game} onValueChange={(value) => setGame(value as WinTargetGame)} options={GAME_OPTIONS} />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium">গতি</p>
              <AdminSelect label="গতি" value={speed} onValueChange={setSpeed} options={SPEEDS} />
            </div>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">কারণ</span>
            <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="যেমন: বড় লসের পর ফেরত" className="h-11 w-full rounded-lg border border-line px-3 text-base" />
          </label>
          <p className="rounded-lg bg-paper p-3 text-xs text-muted">প্লেয়ার যে ঘরে বেট করবে সেটাই জিতবে, যতক্ষণ না লক্ষ্য পূরণ হয়। একই ঘরে অন্য প্লেয়ার থাকলে সেও জিতবে, তাই সিস্টেম সবচেয়ে কম খরচের ঘরটা বেছে নেয়। দৈনিক লস-সীমা ছুঁলে জরুরি ব্রেক এটাকেও থামিয়ে দেবে।</p>
          <div className="flex gap-2">
            <button type="submit" disabled={!valid || start.isPending} className="inline-flex h-10 items-center gap-2 rounded-lg bg-navy px-4 text-sm font-medium text-white disabled:opacity-40">
              {start.isPending && <Loader2 className="size-4 animate-spin" />} শুরু করুন
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-lg border border-line px-4 text-sm">বাতিল</button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Every running (or recent) target, for the profit/loss page. */
export function WinTargetList() {
  const canManage = hasAdminPermission(useAdminIdentity().role, "house_profit.manage");
  const [status, setStatus] = useState<"active" | "all">("active");
  const targets = useQuery({ queryKey: ["admin", "win-targets", "list", status], queryFn: () => adminClient.winTargets.list(status), refetchInterval: 15_000 });
  const stop = useStop();

  return (
    <Section
      title="প্লেয়ার জেতানোর লক্ষ্য"
      description="যেসব প্লেয়ারকে নির্দিষ্ট পরিমাণ কয়েন জেতানো হচ্ছে। নতুন লক্ষ্য দিতে ড্যাশবোর্ডে প্লেয়ারের নামে চাপুন।"
      actions={<div className="w-40"><AdminSelect label="দেখান" value={status} onValueChange={(value) => setStatus(value as "active" | "all")} options={[{ value: "active", label: "চলছে" }, { value: "all", label: "সব" }]} /></div>}
    >
      {targets.isError && <AdminErrorAlert error={targets.error} onRetry={() => void targets.refetch()} compact />}
      <ResponsiveTable<PlayerWinTarget>
        rows={targets.data ?? []}
        rowKey={(row) => row.id}
        loading={targets.isLoading}
        empty={<EmptyState title={status === "active" ? "এখন কাউকে জেতানো হচ্ছে না" : "এখনো কোনো লক্ষ্য দেওয়া হয়নি"} description="ড্যাশবোর্ড → প্লেয়ারদের ফলাফল থেকে একজন প্লেয়ারে চাপুন, তারপর “জেতানো শুরু করুন”।" />}
        columns={[
          {
            key: "player",
            header: "প্লেয়ার",
            primary: true,
            cell: (row) => (
              <span className="block min-w-0">
                <span className="block truncate font-medium">{row.display_name || row.user_id}</span>
                <span className="block truncate text-xs text-muted">{row.app_name ?? "অ্যাপ নেই"}{row.external_user_id && ` · আইডি ${row.external_user_id}`} · {gameLabel(row.game_code)}</span>
              </span>
            ),
          },
          { key: "progress", header: "অগ্রগতি", cell: (row) => <div className="min-w-48"><Progress target={row} /></div> },
          { key: "status", header: "অবস্থা", cell: (row) => <span className={cn("rounded-full px-2 py-0.5 text-sm", row.status === "active" ? "bg-ledger-soft text-ledger" : "bg-paper text-muted")}>{STATUS_BN[row.status]}</span> },
          {
            key: "action",
            header: "",
            align: "right",
            cell: (row) =>
              canManage && row.status === "active" ? (
                <button type="button" disabled={stop.isPending} onClick={(event) => { event.stopPropagation(); stop.mutate(row.id); }} className="h-8 rounded-lg border border-line px-3 text-sm">
                  বন্ধ করুন
                </button>
              ) : null,
          },
        ]}
      />
    </Section>
  );
}
