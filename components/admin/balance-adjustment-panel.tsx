"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Loader2, Minus, Plus, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader, ResponsiveTable, Section } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatRelative } from "@/lib/admin-format";
import { hasAdminPermission, isApprovalExempt } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type { AdminApproval, AdminWalletSearchItem, WalletAdjustmentInput } from "@/types/admin";

const approvalPayload = (approval: AdminApproval): WalletAdjustmentInput | null => {
  const payload = approval.payload as Partial<WalletAdjustmentInput>;
  if (!payload.user_id || !payload.direction || !payload.amount || !payload.reason || !payload.ticket_reference) return null;
  return { user_id: payload.user_id, direction: payload.direction, amount: payload.amount, reason: payload.reason, ticket_reference: payload.ticket_reference, approval_id: approval.id };
};

const playerName = (wallet: AdminWalletSearchItem) => wallet.player?.display_name?.trim() || (wallet.player ? `প্লেয়ার ${wallet.player.external_user_id}` : wallet.user_id);

function PlayerCell({ wallet }: { wallet: AdminWalletSearchItem }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate font-medium">{playerName(wallet)}</span>
      <span className="block truncate text-xs text-muted">
        {wallet.player ? <>অ্যাপের আইডি <span className="font-medium text-navy">{wallet.player.external_user_id}</span></> : "অ্যাপের তথ্য নেই"}
      </span>
    </span>
  );
}

export function BalanceAdjustmentPanel() {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const canAdjust = hasAdminPermission(identity.role, "wallet.adjust.create");
  const canSeeApprovals = hasAdminPermission(identity.role, "approval.read");
  const instant = isApprovalExempt(identity.role);

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [appId, setAppId] = useState("all");
  const [selected, setSelected] = useState<AdminWalletSearchItem | null>(null);
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [ticket, setTicket] = useState("");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: "1", limit: "20" });
  if (debounced) params.set("search", debounced);
  if (appId !== "all") params.set("platform_app_id", appId);
  const wallets = useQuery({ queryKey: ["admin", "wallets", params.toString()], queryFn: () => adminClient.wallets(`?${params.toString()}`), placeholderData: keepPreviousData });
  const apps = useQuery({ queryKey: ["admin", "platform-users", "apps"], queryFn: adminClient.platformUserApps, staleTime: 5 * 60_000 });
  const approvals = useQuery({
    queryKey: ["admin", "approvals", "wallet"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    enabled: canSeeApprovals,
    select: (result) => result.data.filter((item) => item.action_type === "wallet.adjust" && ["pending", "approved"].includes(item.status)),
  });

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["admin", "wallets"] }), queryClient.invalidateQueries({ queryKey: ["admin", "approvals"] })]);

  const adjust = useMutation({
    mutationFn: adminClient.adjustWallet,
    onSuccess: async (result) => {
      if (result.status === "pending_approval") {
        toast.success("অনুমোদনের জন্য পাঠানো হয়েছে", { description: "আরেকজন অ্যাডমিন অনুমোদন দিলে নিচে “চালু করুন” চাপুন।" });
      } else if (result.host_sync === "confirmed") {
        toast.success("ব্যালান্স বদলানো হয়েছে", { description: `${result.host_app_name ?? "অ্যাপ"}-এর ওয়ালেটেও একই পরিমাণ বদলেছে — দুই জায়গায় মিল আছে।` });
      } else if (result.host_sync === "pending") {
        toast.warning("গেমে বদলেছে, অ্যাপে পাঠানো হচ্ছে", { description: `${result.host_app_name ?? "অ্যাপ"} এখনই সাড়া দেয়নি। সিস্টেম নিজে বারবার পাঠাবে, কয়েন হারাবে না। কয়েক মিনিট পর আবার দেখুন।` });
      } else {
        toast.success("ব্যালান্স বদলানো হয়েছে");
        if (result.wallet && selected) setSelected({ ...selected, balance: result.wallet.balance, version: result.wallet.version });
      }
      setConfirming(false);
      setAmount("");
      setTicket("");
      setReason("");
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "ব্যালান্স বদলানো যায়নি"),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) => (decision === "approve" ? adminClient.approve(id, "ব্যালান্স পেজ থেকে অনুমোদিত") : adminClient.reject(id, "ব্যালান্স পেজ থেকে বাতিল")),
    onSuccess: async (_data, variables) => {
      toast.success(variables.decision === "approve" ? "অনুমোদন দিয়েছেন" : "অনুরোধ বাতিল করেছেন");
      await refresh();
    },
    onError: (error) => notifyAdminError(error),
  });

  const amountValue = /^[1-9]\d*$/.test(amount) ? BigInt(amount) : null;
  const current = selected ? BigInt(selected.balance) : 0n;
  const after = amountValue === null ? null : direction === "credit" ? current + amountValue : current - amountValue;
  const formValid = Boolean(selected && amountValue && ticket.trim().length >= 3 && reason.trim().length >= 3 && after !== null && after >= 0n);

  return (
    <div>
      <PageHeader title="ইউজারের ব্যালান্স" description="প্লেয়ারের ওয়ালেট খুঁজে কারণসহ কয়েন যোগ করুন বা কাটুন। প্রতিটি পরিবর্তনের রেকর্ড থাকে।" />
      {!canAdjust && <p className="mb-5 rounded-xl bg-paper p-3 text-sm">আপনার ভূমিকায় ব্যালান্স শুধু দেখা যাবে, বদলানো যাবে না।</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Section title="প্লেয়ার খুঁজুন" description="প্লেয়ারের অ্যাপের ইউজার আইডি বা নাম লিখুন, তারপর তালিকা থেকে বেছে নিন।">
          <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="relative block">
              <span className="sr-only">অ্যাপের ইউজার আইডি বা নাম</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="অ্যাপের ইউজার আইডি বা নাম" className="h-11 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-base" />
            </label>
            <AdminSelect label="অ্যাপ" value={appId} onValueChange={setAppId} options={[{ value: "all", label: "সব অ্যাপ" }, ...(apps.data ?? []).map((app) => ({ value: app.id, label: app.app_name }))]} />
          </div>
          {wallets.isError && <AdminErrorAlert error={wallets.error} onRetry={() => void wallets.refetch()} compact />}
          <ResponsiveTable
            rows={wallets.data?.data ?? []}
            rowKey={(row) => row.id}
            loading={wallets.isLoading}
            onRowClick={(row) => { setSelected(row); setConfirming(false); }}
            selectedKey={selected?.id}
            empty={<EmptyState title="কোনো ওয়ালেট পাওয়া যায়নি" description="অ্যাপের ইউজার আইডি বা নাম ঠিক আছে কিনা দেখুন, অথবা অন্য অ্যাপ বাছুন। প্লেয়ার একবার গেম খুললে তার ওয়ালেট তৈরি হয়।" />}
            columns={[
              { key: "user", header: "প্লেয়ার", primary: true, cell: (row) => <PlayerCell wallet={row} /> },
              { key: "app", header: "অ্যাপ", cell: (row) => row.player?.app_name ? <span className="rounded-full bg-paper px-2 py-0.5 text-sm">{row.player.app_name}</span> : <span className="text-muted">—</span> },
              { key: "balance", header: "ব্যালান্স", align: "right", cell: (row) => <span className="font-semibold">{formatCoins(row.balance)}</span> },
              { key: "updated", header: "শেষ পরিবর্তন", hideOnMobile: true, cell: (row) => <span className="text-sm text-muted">{formatRelative(row.updated_at)}</span> },
            ]}
          />
        </Section>

        <Section title="ব্যালান্স বদলান" className="xl:sticky xl:top-20 xl:self-start">
          {!selected ? (
            <EmptyState title="আগে একজন প্লেয়ার বেছে নিন" description="বাঁ পাশের তালিকা থেকে একটি ওয়ালেটে চাপুন।" />
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => { event.preventDefault(); if (formValid) setConfirming(true); }}
            >
              <div className="rounded-xl bg-navy p-4 text-white">
                <p className="truncate font-semibold">{playerName(selected)}</p>
                {selected.player && <p className="text-sm text-white/70">{selected.player.app_name ?? "অ্যাপ"} · অ্যাপের আইডি <span className="font-medium text-white">{selected.player.external_user_id}</span></p>}
                <p className="mt-3 text-sm text-white/70">বর্তমান ব্যালান্স</p>
                <p className="text-3xl font-bold">{formatCoins(selected.balance)} <span className="text-base font-normal text-white/60">কয়েন</span></p>
              </div>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="কী করবেন">
                {(["credit", "debit"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={direction === value}
                    onClick={() => setDirection(value)}
                    className={cn("flex h-11 items-center justify-center gap-2 rounded-xl border font-medium", direction === value ? (value === "credit" ? "border-ledger bg-ledger-soft text-ledger" : "border-loss bg-loss-soft text-loss") : "border-line")}
                  >
                    {value === "credit" ? <Plus className="size-4" /> : <Minus className="size-4" />}
                    {value === "credit" ? "কয়েন যোগ" : "কয়েন কাটা"}
                  </button>
                ))}
              </div>
              <label className="block">
                <span className="mb-1 block font-medium">পরিমাণ (কয়েন)</span>
                <input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className="h-11 w-full rounded-lg border border-line px-3 text-base" />
              </label>
              {after !== null && (
                <p className={cn("flex flex-wrap items-center gap-2 rounded-xl p-3", after < 0n ? "bg-loss-soft text-loss" : "bg-paper")}>
                  <span>{formatCoins(current)}</span>
                  <ArrowRight className="size-4" aria-label="থেকে" />
                  <span className="font-semibold">{formatCoins(after)} কয়েন</span>
                  {after < 0n && <span className="w-full text-sm">ব্যালান্স শূন্যের নিচে যেতে পারে না — কম পরিমাণ দিন।</span>}
                </p>
              )}
              <label className="block">
                <span className="mb-1 block font-medium">টিকিট নম্বর</span>
                <input value={ticket} onChange={(event) => setTicket(event.target.value)} placeholder="যেমন SUPPORT-1234" className="h-11 w-full rounded-lg border border-line px-3 text-base" />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium">কারণ</span>
                <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="কেন বদলাচ্ছেন" className="text-base" />
              </label>
              <button type="submit" disabled={!canAdjust || !formValid} className="h-11 w-full rounded-xl bg-navy font-medium text-white disabled:opacity-40">
                পরের ধাপ — মিলিয়ে দেখুন
              </button>
            </form>
          )}
        </Section>
      </div>

      {canSeeApprovals && (approvals.data?.length ?? 0) > 0 && (
        <Section title="অপেক্ষমাণ অনুরোধ" description="বড় পরিমাণে আরেকজন অ্যাডমিনের অনুমোদন লাগে। অনুমোদনের পর অনুরোধকারী “চালু করুন” চাপেন।" className="mt-6">
          <ul className="space-y-3">
            {(approvals.data ?? []).map((approval) => {
              const payload = approval.payload as Partial<WalletAdjustmentInput>;
              const mine = approval.requested_by_admin_id === identity.id;
              const ready = approvalPayload(approval);
              return (
                <li key={approval.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <span className={payload.direction === "debit" ? "text-loss" : "text-ledger"}>{payload.direction === "debit" ? "−" : "+"}{formatCoins(payload.amount)}</span> কয়েন · <span className="break-all">{payload.user_id}</span>
                    </p>
                    <p className="text-sm text-muted">“{payload.reason}” · {mine ? "আপনার অনুরোধ" : "অন্য অ্যাডমিন"} · {formatRelative(approval.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {approval.status === "pending" && !mine && hasAdminPermission(identity.role, "approval.decide") && (
                      <>
                        <button type="button" onClick={() => decide.mutate({ id: approval.id, decision: "approve" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ledger px-3 text-sm font-medium text-white"><CheckCircle2 className="size-4" /> অনুমোদন দিন</button>
                        <button type="button" onClick={() => decide.mutate({ id: approval.id, decision: "reject" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"><XCircle className="size-4" /> বাতিল</button>
                      </>
                    )}
                    {approval.status === "pending" && mine && <span className="text-sm text-muted">আরেকজন অ্যাডমিনের অপেক্ষায়</span>}
                    {approval.status === "approved" && mine && ready && (
                      <button type="button" disabled={adjust.isPending} onClick={() => adjust.mutate(ready)} className="h-9 rounded-lg bg-navy px-3 text-sm font-medium text-white">চালু করুন</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="admin-console">
          <DialogHeader>
            <DialogTitle>মিলিয়ে দেখুন</DialogTitle>
            <DialogDescription>
              {instant ? "নিশ্চিত করলে সাথে সাথে বদলে যাবে।" : "বড় পরিমাণ হলে আরেকজন অ্যাডমিনের অনুমোদন লাগবে।"}
              {selected?.player?.wallet_mode === "seamless" && ` ${selected.player.app_name ?? "অ্যাপ"}-এর ওয়ালেটেও একই পরিমাণ ${direction === "credit" ? "যোগ" : "কাটা"} হবে।`}
            </DialogDescription>
          </DialogHeader>
          {selected && after !== null && (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">প্লেয়ার</dt><dd className="min-w-0 text-right font-medium"><span className="block truncate">{playerName(selected)}</span>{selected.player && <span className="block text-xs font-normal text-muted">{selected.player.app_name} · আইডি {selected.player.external_user_id}</span>}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{direction === "credit" ? "যোগ হবে" : "কাটা হবে"}</dt><dd className={cn("font-semibold", direction === "credit" ? "text-ledger" : "text-loss")}>{formatCoins(amount)} কয়েন</dd></div>
              <div className="flex justify-between gap-3 rounded-xl bg-paper p-3"><dt>ব্যালান্স</dt><dd className="font-semibold">{formatCoins(current)} → {formatCoins(after)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">কারণ</dt><dd className="text-right">{reason}</dd></div>
            </dl>
          )}
          <DialogFooter>
            <button type="button" onClick={() => setConfirming(false)} className="h-10 rounded-xl border border-line px-4">ফিরে যান</button>
            <button
              type="button"
              disabled={adjust.isPending}
              onClick={() => selected && adjust.mutate({ user_id: selected.user_id, direction, amount, ticket_reference: ticket.trim(), reason: reason.trim() })}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 font-medium text-white disabled:opacity-40"
            >
              {adjust.isPending && <Loader2 className="size-4 animate-spin" />} নিশ্চিত করুন
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
