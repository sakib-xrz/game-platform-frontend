"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Loader2, Search, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { ROUND_STATUS_BN } from "@/components/admin/game/shared";
import { Coins, EmptyState, PageHeader, ResponsiveTable, Section } from "@/components/admin/ui";
import { Textarea } from "@/components/ui/textarea";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCount, formatDateTime } from "@/lib/admin-format";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { gameNameBn } from "@/lib/house-profit-labels";
import { cn } from "@/lib/utils";
import type { DataPurgeKind, DataPurgeMode } from "@/types/admin";

const KINDS: Array<{ value: DataPurgeKind; label: string; hint: string }> = [
  { value: "bet", label: "একটি বেট", hint: "শুধু এই বেটটা মুছবে, রাউন্ডের বাকি বেট থাকবে।" },
  { value: "round", label: "পুরো রাউন্ড", hint: "রাউন্ড আর তার ভেতরের সব বেট (বটসহ) মুছবে।" },
];

const MODES: Array<{ value: DataPurgeMode; label: string; detail: string }> = [
  {
    value: "reverse_coins",
    label: "ব্যালান্সসহ উল্টে দিয়ে মুছুন",
    detail: "প্লেয়ার বেটের কয়েন ফেরত পাবে, জেতা বা ফেরত পাওয়া কয়েন কেটে নেওয়া হবে — হোস্ট অ্যাপের ওয়ালেটেও। তারপর রেকর্ড মুছবে।",
  },
  {
    value: "records_only",
    label: "শুধু ডেটা মুছুন",
    detail: "রেকর্ড আর লাভ-লসের হিসাব থেকে মুছবে। প্লেয়ারের এখনকার ব্যালান্স যেমন আছে তেমনই থাকবে।",
  },
];

const signed = (value: string) => (BigInt(value) > 0n ? `+${formatCount(value)}` : formatCount(value));

function PurgeForm() {
  const params = useSearchParams();
  const [kind, setKind] = useState<DataPurgeKind>(params.get("kind") === "round" ? "round" : "bet");
  const [id, setId] = useState(params.get("id") ?? "");
  const [mode, setMode] = useState<DataPurgeMode>("reverse_coins");
  const [reason, setReason] = useState("");
  const [confirmId, setConfirmId] = useState("");

  const preview = useMutation({ mutationFn: () => adminClient.dataPurge.preview(kind, id.trim()) });
  const execute = useMutation({
    mutationFn: () => adminClient.dataPurge.execute({ kind, id: id.trim(), mode, confirm_id: confirmId.trim(), reason: reason.trim() }),
    onSuccess: (result) => {
      toast.success(result.kind === "round" ? `রাউন্ড #${result.round_number} মুছে ফেলা হয়েছে` : "বেট মুছে ফেলা হয়েছে", {
        description:
          result.host_pending > 0
            ? `${result.host_pending} জন প্লেয়ারের কয়েন হোস্ট অ্যাপে পাঠানো হচ্ছে — সিস্টেম নিজে বারবার পাঠাবে।`
            : result.reversed_players > 0
              ? `${result.reversed_players} জন প্লেয়ারের ব্যালান্স উল্টে দেওয়া হয়েছে।`
              : "লাভ-লসের হিসাব থেকেও বাদ দেওয়া হয়েছে।",
      });
      preview.reset();
      setId("");
      setConfirmId("");
      setReason("");
    },
    onError: (error) => notifyAdminError(error, "মোছা যায়নি"),
  });

  // A prefilled ID (from the dashboard's copy/delete link) previews right away.
  const prefilled = params.get("id");
  useEffect(() => {
    if (prefilled) preview.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefilled]);

  const data = preview.data;
  const stale = data && (data.target_id !== id.trim() || data.kind !== kind);
  const blocked = mode === "reverse_coins" && (data?.blocked_players.length ?? 0) > 0;
  const canDelete = Boolean(data && !stale && data.ready && !blocked && reason.trim().length >= 3 && confirmId.trim() === id.trim() && !execute.isPending);

  return (
    <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
      <Section title="কী মুছবেন" className="xl:self-start">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (id.trim()) preview.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="কী মুছবেন">
            {KINDS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                onClick={() => setKind(option.value)}
                className={cn("h-11 rounded-xl border font-medium", kind === option.value ? "border-navy bg-navy text-white" : "border-line")}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">{KINDS.find((option) => option.value === kind)?.hint}</p>
          <label className="block">
            <span className="mb-1 block font-medium">{kind === "round" ? "রাউন্ড আইডি" : "বেট আইডি"}</span>
            <input
              value={id}
              onChange={(event) => setId(event.target.value)}
              placeholder="ড্যাশবোর্ডের প্লেয়ার তালিকা থেকে কপি করে দিন"
              className="h-11 w-full rounded-lg border border-line bg-white px-3 font-mono text-sm"
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          <button type="submit" disabled={!id.trim() || preview.isPending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy font-medium text-white disabled:opacity-40">
            {preview.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            কী কী মুছবে দেখুন
          </button>
        </form>
      </Section>

      <div className="min-w-0 space-y-6">
        {preview.isError && <AdminErrorAlert error={preview.error} onRetry={() => preview.mutate()} />}
        {!data && !preview.isError && (
          <Section>
            <EmptyState title="আগে আইডি দিয়ে দেখুন" description="মোছার আগে এখানে দেখাবে কোন গেম, কোন রাউন্ড, কত বেট আর কোন প্লেয়ারের ব্যালান্সে কী হবে।" />
          </Section>
        )}

        {data && (
          <>
            <Section title={`${gameNameBn(data.game, data.game_name)} · রাউন্ড #${data.round_number}`} description={`${ROUND_STATUS_BN[data.round_status] ?? data.round_status} · শুরু ${formatDateTime(data.round_started_at)}`}>
              {stale && <p className="mb-4 rounded-xl bg-coin-soft p-3 text-sm">আইডি বা ধরন বদলেছেন — নতুন করে “কী কী মুছবে দেখুন” চাপুন।</p>}
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-paper p-3"><dt className="text-sm text-muted">মুছবে এমন বেট</dt><dd className="text-lg font-semibold">{formatCount(data.bet_count)}{data.bot_bet_count > 0 && <span className="text-sm font-normal text-muted"> (বট {formatCount(data.bot_bet_count)})</span>}</dd></div>
                <div className="rounded-xl bg-paper p-3"><dt className="text-sm text-muted">প্লেয়ারদের বেট</dt><dd className="text-lg font-semibold"><Coins value={data.totals.stake} short={false} /></dd></div>
                <div className="rounded-xl bg-paper p-3"><dt className="text-sm text-muted">জিতে পেয়েছে + ফেরত</dt><dd className="text-lg font-semibold"><Coins value={(BigInt(data.totals.payout) + BigInt(data.totals.refund)).toString()} short={false} /></dd></div>
                <div className="rounded-xl bg-paper p-3"><dt className="text-sm text-muted">লাভ-লস থেকে বাদ যাবে</dt><dd className="text-lg font-semibold"><Coins value={data.totals.company_profit} short={false} /></dd></div>
              </dl>
              {!data.ready && (
                <p className="mt-4 flex gap-2 rounded-xl bg-coin-soft p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-coin" /> ড্যাশবোর্ডের হিসাব এই রাউন্ড পর্যন্ত এখনো পৌঁছায়নি। ১-২ মিনিট পর আবার দেখুন।</p>
              )}
            </Section>

            <Section title="প্লেয়ারদের ব্যালান্সে কী হবে" description="বট বাদে আসল প্লেয়ার। “উল্টে দিলে” কলাম দেখায় ব্যালান্সসহ মুছলে কত যোগ (+) বা কাটা (−) হবে।">
              <ResponsiveTable
                rows={data.players}
                rowKey={(row) => row.user_id}
                empty={<EmptyState title="কোনো আসল প্লেয়ার নেই" description="শুধু বটের বেট — কারো ব্যালান্স বদলাবে না।" />}
                columns={[
                  {
                    key: "player",
                    header: "প্লেয়ার",
                    primary: true,
                    cell: (row) => (
                      <span className="block min-w-0">
                        <span className="block truncate font-medium">{row.display_name || row.user_id}</span>
                        <span className="block truncate text-xs text-muted">{row.app_name ?? "অ্যাপ নেই"}{row.external_user_id && ` · আইডি ${row.external_user_id}`}</span>
                      </span>
                    ),
                  },
                  { key: "stake", header: "বেট", align: "right", cell: (row) => <Coins value={row.stake} short={false} /> },
                  { key: "won", header: "জিতে/ফেরত", align: "right", cell: (row) => <Coins value={(BigInt(row.payout) + BigInt(row.refund)).toString()} short={false} /> },
                  { key: "reversal", header: "উল্টে দিলে", align: "right", cell: (row) => <span className={cn("font-semibold", BigInt(row.reversal) < 0n ? "text-loss" : BigInt(row.reversal) > 0n ? "text-ledger" : "")}>{signed(row.reversal)}</span> },
                  {
                    key: "balance",
                    header: "ব্যালান্স",
                    align: "right",
                    cell: (row) => (
                      <span className={cn("inline-flex items-center gap-1 text-sm", data.blocked_players.includes(row.user_id) && "text-loss")}>
                        {formatCount(row.balance)} <ArrowRight className="size-3" aria-label="হবে" /> {formatCount(row.balance_after_reversal)}
                      </span>
                    ),
                  },
                ]}
              />
            </Section>

            <Section title="কীভাবে মুছবেন">
              <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="কীভাবে মুছবেন">
                {MODES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={mode === option.value}
                    onClick={() => setMode(option.value)}
                    className={cn("rounded-xl border p-4 text-left", mode === option.value ? "border-navy ring-2 ring-navy/15" : "border-line")}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <span className={cn("grid size-4 place-items-center rounded-full border", mode === option.value ? "border-navy" : "border-line")}>{mode === option.value && <span className="size-2 rounded-full bg-navy" />}</span>
                      {option.label}
                    </span>
                    <span className="mt-1 block text-sm text-muted">{option.detail}</span>
                  </button>
                ))}
              </div>
              {blocked && (
                <p className="mt-4 flex gap-2 rounded-xl bg-loss-soft p-3 text-sm text-loss"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> লাল চিহ্নিত প্লেয়ারের কাছে উল্টানোর মতো কয়েন নেই। “শুধু ডেটা মুছুন” বেছে নিন, অথবা আগে তার ব্যালান্স ঠিক করুন।</p>
              )}

              <div className="mt-5 space-y-4 rounded-xl border border-loss/30 bg-loss-soft/40 p-4">
                <p className="flex gap-2 text-sm"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-loss" /> এটা স্থায়ী — মোছা রেকর্ড ফেরানো যাবে না। কে, কখন, কী মুছেছে তা পুরো কপিসহ অডিট লগে থাকবে।</p>
                <label className="block">
                  <span className="mb-1 block font-medium">কারণ</span>
                  <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="যেমন: টেস্ট অ্যাকাউন্টের বেট" className="bg-white text-base" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium">নিশ্চিত করতে আইডিটা আবার লিখুন</span>
                  <input value={confirmId} onChange={(event) => setConfirmId(event.target.value)} placeholder={id.trim()} className="h-11 w-full rounded-lg border border-line bg-white px-3 font-mono text-sm" spellCheck={false} autoComplete="off" onPaste={(event) => event.preventDefault()} />
                  <span className="mt-1 block text-xs text-muted">ভুল করে মোছা ঠেকাতে এখানে পেস্ট করা যাবে না।</span>
                </label>
                <button
                  type="button"
                  disabled={!canDelete}
                  onClick={() => execute.mutate()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-loss font-medium text-white disabled:opacity-40 sm:w-auto sm:px-6"
                >
                  {execute.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  {mode === "reverse_coins" ? "ব্যালান্স উল্টে স্থায়ীভাবে মুছুন" : "স্থায়ীভাবে মুছুন"}
                </button>
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

export function DataPurgePanel() {
  const identity = useAdminIdentity();
  if (!hasAdminPermission(identity.role, "data.purge")) {
    return (
      <div>
        <PageHeader title="ডেটা মুছুন" />
        <Section><EmptyState title="শুধু সুপার অ্যাডমিনের জন্য" description="রাউন্ড বা বেট মুছতে সুপার অ্যাডমিনকে বলুন।" /></Section>
      </div>
    );
  }
  return (
    <div>
      <PageHeader title="ডেটা মুছুন" description="রাউন্ড বা বেটের আইডি দিয়ে রেকর্ড স্থায়ীভাবে মুছুন। লাভ-লস, ড্যাশবোর্ড আর প্লেয়ারের হিসাব থেকেও বাদ যাবে।" />
      <Suspense>
        <PurgeForm />
      </Suspense>
    </div>
  );
}
