"use client";

import { useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Coins, EmptyState, ListSkeleton, ResponsiveTable, Section, SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatCount, formatDateTime, formatRelative } from "@/lib/admin-format";
import { permissionsFor } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type { AdminApproval, AdminRoundSummary, GameSlug } from "@/types/admin";
import type { GameDescriptor } from "./descriptors";
import { ROUND_STATUS_BN } from "./shared";

function PlayerLookup({ slug }: { slug: GameSlug }) {
  const [input, setInput] = useState("");
  const [userId, setUserId] = useState("");
  const player = useQuery({ queryKey: ["game-ops", slug, "player", userId], queryFn: () => adminClient.gameOps(slug).player(userId), enabled: Boolean(userId) });
  const submit = (event: FormEvent) => { event.preventDefault(); setUserId(input.trim()); };
  return (
    <Section title="একজন প্লেয়ারের হিসাব" description="এই গেমে প্লেয়ার কত বেট করেছে, কত জিতেছে আর কত ফেরত পেয়েছে।">
      <form onSubmit={submit} className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">প্লেয়ার আইডি</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="প্লেয়ার আইডি" className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3" />
        </label>
        <button type="submit" disabled={!input.trim()} className="h-10 rounded-lg bg-navy px-4 font-medium text-white disabled:opacity-40">খুঁজুন</button>
      </form>
      {player.isFetching && !player.data && <div className="mt-4"><SkeletonBlock className="h-14 w-full" /></div>}
      {player.isError && <div className="mt-3"><AdminErrorAlert error={player.error} onRetry={() => void player.refetch()} compact /></div>}
      {player.data && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <div><dt className="text-muted">ব্যালান্স</dt><dd className="font-semibold">{formatCoins(player.data.wallet?.balance)}</dd></div>
          <div><dt className="text-muted">বেট সংখ্যা</dt><dd className="font-semibold">{formatCount(player.data.totals.bet_count)}</dd></div>
          <div><dt className="text-muted">মোট বেট</dt><dd className="font-semibold">{formatCoins(player.data.totals.total_bet_amount)}</dd></div>
          <div><dt className="text-muted">জিতেছে</dt><dd className="font-semibold">{formatCoins(player.data.totals.total_payout)}</dd></div>
          <div><dt className="text-muted">ফেরত পেয়েছে</dt><dd className="font-semibold">{formatCoins(player.data.totals.total_refunded)}</dd></div>
        </dl>
      )}
    </Section>
  );
}

export function RoundsTab({ slug }: { slug: GameSlug }) {
  const can = permissionsFor(useAdminIdentity().role);
  const [page, setPage] = useState(1);
  const rounds = useQuery({
    queryKey: ["game-ops", slug, "rounds", page],
    queryFn: () => adminClient.gameOps(slug).rounds(`?page=${page}&limit=20`),
    refetchInterval: page === 1 ? 10_000 : false,
    placeholderData: keepPreviousData,
  });
  const total = rounds.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 20));
  return (
    <div className="space-y-6">
      <Section title="রাউন্ডসমূহ" description="সবচেয়ে নতুন রাউন্ড উপরে। প্রথম পেজ প্রতি 10 সেকেন্ডে আপডেট হয়।">
        {rounds.isError && <AdminErrorAlert error={rounds.error} onRetry={() => void rounds.refetch()} compact />}
        <ResponsiveTable<AdminRoundSummary>
          rows={rounds.data?.data ?? []}
          rowKey={(row) => row.id}
          loading={rounds.isLoading}
          empty={<EmptyState title="এখনো কোনো রাউন্ড হয়নি" />}
          columns={[
            { key: "round", header: "রাউন্ড", primary: true, cell: (row) => <span className="font-semibold">#{row.round_number}</span> },
            { key: "status", header: "অবস্থা", cell: (row) => <span className={cn("rounded-full px-2 py-0.5 text-sm", row.status === "cancelled" ? "bg-loss-soft text-loss" : "bg-paper")}>{ROUND_STATUS_BN[row.status] ?? row.status}</span> },
            { key: "winner", header: "বিজয়ী", cell: (row) => row.result?.winning_option?.name ?? "—" },
            { key: "bets", header: "বেট সংখ্যা", align: "right", cell: (row) => formatCount(row._count.bets) },
            { key: "when", header: "শুরু", cell: (row) => <span className="text-sm text-muted">{formatDateTime(row.betting_started_at)}</span> },
            { key: "reason", header: "বাতিলের কারণ", hideOnMobile: true, cell: (row) => row.cancellation_reason ?? "—" },
          ]}
        />
        {total > 20 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted">মোট {formatCount(total)} রাউন্ড · পেজ {page} / {pages}</span>
            <span className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-9 rounded-lg border border-line bg-white px-3 disabled:opacity-40">আগের</button>
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="h-9 rounded-lg border border-line bg-white px-3 disabled:opacity-40">পরের</button>
            </span>
          </div>
        )}
      </Section>
      {can["wallet.read"] && <PlayerLookup slug={slug} />}
    </div>
  );
}

const SEVERITY = { critical: { label: "জরুরি", tone: "bg-loss-soft text-loss" }, warning: { label: "সতর্কতা", tone: "bg-coin-soft text-coin" }, info: { label: "তথ্য", tone: "bg-paper text-muted" } } as const;

/** Known alert codes, explained in plain words; others show the system message. */
const ALERT_EXPLAIN: Record<string, string> = {
  HOUSE_DAILY_LOSS_LIMIT_HIT: "আজকের লস দৈনিক সর্বোচ্চ সীমা ছুঁয়েছে। আজ আর কোনো প্লেয়ার জিতবে না; কাল থেকে স্বাভাবিক।",
  SEAMLESS_CREDIT_UNDELIVERED: "একজন প্লেয়ারের জেতা কয়েন হোস্ট অ্যাপে পৌঁছায়নি। সিস্টেম বারবার চেষ্টা করছে; হোস্ট অ্যাপের ওয়ালেট ঠিক আছে কিনা দেখুন।",
};
const WORKER_HINT = "গেম চালানোর ব্যাকগ্রাউন্ড প্রসেস (worker) সাড়া দিচ্ছে না। সার্ভারে worker চালু আছে কিনা দেখুন — না থাকলে রাউন্ড এগোবে না।";

export function AlertsTab({ slug }: { slug: GameSlug }) {
  const can = permissionsFor(useAdminIdentity().role);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"open" | "acknowledged" | "resolved">("open");
  const alerts = useQuery({ queryKey: ["game-ops", slug, "alerts", status], queryFn: () => adminClient.gameOps(slug).alerts(`?page=1&limit=50&status=${status}`), refetchInterval: 30_000 });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "acknowledge" | "resolve" }) => (action === "acknowledge" ? adminClient.gameOps(slug).acknowledgeAlert(id) : adminClient.gameOps(slug).resolveAlert(id)),
    onSuccess: async () => { toast.success("অ্যালার্ট আপডেট হয়েছে"); await queryClient.invalidateQueries({ queryKey: ["game-ops", slug, "alerts"] }); },
    onError: (error) => notifyAdminError(error),
  });
  return (
    <Section title="অ্যালার্ট" description="সিস্টেম যে সমস্যাগুলো নিজে ধরেছে (সব গেমের)। দেখে থাকলে “দেখেছি”, ঠিক হয়ে গেলে “সমাধান হয়েছে” চাপুন।"
      actions={
        <div className="flex gap-1 rounded-lg bg-paper p-1" role="group" aria-label="কোন অ্যালার্ট">
          {(["open", "acknowledged", "resolved"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={cn("h-8 rounded-md px-3 text-sm", status === value ? "bg-white font-medium shadow-sm" : "text-muted")}>
              {value === "open" ? "খোলা" : value === "acknowledged" ? "দেখা হয়েছে" : "সমাধান হয়েছে"}
            </button>
          ))}
        </div>
      }
    >
      {alerts.isError && <AdminErrorAlert error={alerts.error} onRetry={() => void alerts.refetch()} compact />}
      {alerts.isLoading && <ListSkeleton />}
      {alerts.data?.data.length === 0 && <EmptyState title={status === "open" ? "কোনো খোলা অ্যালার্ট নেই" : "এই তালিকা খালি"} description={status === "open" ? "সব ঠিকঠাক চলছে।" : undefined} />}
      <ul className="space-y-3">
        {(alerts.data?.data ?? []).map((alert) => {
          const severity = SEVERITY[alert.severity];
          const explain = ALERT_EXPLAIN[alert.code] ?? (/worker lease/i.test(alert.message) ? WORKER_HINT : null);
          return (
            <li key={alert.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={cn("rounded-full px-2 py-0.5 font-medium", severity.tone)}>{severity.label}</span>
                <span className="text-muted">{alert.source} · {formatRelative(alert.last_seen_at)}</span>
              </div>
              <p className="mt-2 font-medium">{explain ?? alert.message}</p>
              {explain && <p className="mt-1 text-sm text-muted">সিস্টেমের বার্তা: {alert.message}</p>}
              {can["ops.alert.manage"] && alert.status !== "resolved" && (
                <div className="mt-3 flex gap-2">
                  {alert.status === "open" && <button type="button" onClick={() => act.mutate({ id: alert.id, action: "acknowledge" })} className="h-9 rounded-lg border border-line px-3 text-sm">দেখেছি</button>}
                  <button type="button" onClick={() => act.mutate({ id: alert.id, action: "resolve" })} className="h-9 rounded-lg border border-line px-3 text-sm">সমাধান হয়েছে</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const AUDIT_ACTION_BN: Array<[RegExp, string]> = [
  [/config\.published$/, "সেটিং পাবলিশ হয়েছে"],
  [/config\.(created|cloned)$/, "নতুন সেটিং ড্রাফট"],
  [/config\.updated$/, "সেটিং বদলানো হয়েছে"],
  [/config\.submitted_for_approval$/, "পাবলিশের অনুরোধ"],
  [/round\.cancel/, "রাউন্ড বাতিল"],
  [/(paused|pause)$/, "বিরতি দেওয়া হয়েছে"],
  [/(resumed|resume)$/, "চালু করা হয়েছে"],
  [/availability/, "গেমের অবস্থা বদল"],
  [/alert\.acknowledged$/, "অ্যালার্ট দেখা হয়েছে"],
  [/alert\.resolved$/, "অ্যালার্ট সমাধান"],
  [/approval\.(approve|approved)$/, "অনুমোদন দিয়েছেন"],
  [/approval\.(reject|rejected)$/, "অনুরোধ বাতিল করেছেন"],
  [/approval\.applied$/, "অনুমোদিত কাজ চালু"],
];
const auditLabel = (action: string) => AUDIT_ACTION_BN.find(([pattern]) => pattern.test(action))?.[1] ?? action;

export function HistoryTab({ game }: { game: GameDescriptor }) {
  const identity = useAdminIdentity();
  const can = permissionsFor(identity.role);
  const queryClient = useQueryClient();
  const audit = useQuery({ queryKey: ["game-ops", game.slug, "audit"], queryFn: () => adminClient.gameOps(game.slug).auditLogs("?page=1&limit=30"), enabled: can["audit.read"] });
  const cancels = useQuery({
    queryKey: ["admin", "approvals", game.slug, "cancel"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    enabled: can["approval.read"],
    select: (result) => result.data.filter((item: AdminApproval) => item.action_type === `${game.approvalPrefix}.round.cancel` && ["pending", "approved"].includes(item.status)),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) => (decision === "approve" ? adminClient.approve(id, "রাউন্ড বাতিল অনুমোদিত") : adminClient.reject(id, "রাউন্ড বাতিল প্রত্যাখ্যাত")),
    onSuccess: async () => { toast.success("সিদ্ধান্ত সেভ হয়েছে"); await queryClient.invalidateQueries({ queryKey: ["admin", "approvals"] }); },
    onError: (error) => notifyAdminError(error),
  });
  const applyCancel = useMutation({
    mutationFn: (approval: AdminApproval) => adminClient.gameOps(game.slug).cancelCurrentRound(String((approval.payload as { reason?: string }).reason ?? ""), approval.id),
    onSuccess: async () => { toast.success("রাউন্ড বাতিল হয়েছে", { description: "সব বেট ফেরত যাবে।" }); await queryClient.invalidateQueries(); },
    onError: (error) => notifyAdminError(error, "বাতিল চালু হয়নি"),
  });

  return (
    <div className="space-y-6">
      {can["approval.read"] && (cancels.data?.length ?? 0) > 0 && (
        <Section title="রাউন্ড বাতিলের অপেক্ষমাণ অনুরোধ">
          <ul className="space-y-3">
            {(cancels.data ?? []).map((approval) => {
              const mine = approval.requested_by_admin_id === identity.id;
              const payload = approval.payload as { reason?: string; exposure?: string };
              return (
                <li key={approval.id} className="rounded-xl border border-line p-4">
                  <p className="font-semibold">“{payload.reason}”</p>
                  <p className="text-sm text-muted">ঝুঁকিতে <Coins value={payload.exposure} short={false} /> কয়েন · {formatRelative(approval.created_at)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {approval.status === "pending" && !mine && can["approval.decide"] && (
                      <>
                        <button type="button" onClick={() => decide.mutate({ id: approval.id, decision: "approve" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ledger px-3 text-sm font-medium text-white"><CheckCircle2 className="size-4" /> অনুমোদন দিন</button>
                        <button type="button" onClick={() => decide.mutate({ id: approval.id, decision: "reject" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"><XCircle className="size-4" /> বাতিল</button>
                      </>
                    )}
                    {approval.status === "pending" && mine && <span className="text-sm text-muted">আরেকজন অ্যাডমিনের অপেক্ষায়</span>}
                    {approval.status === "approved" && mine && <button type="button" onClick={() => applyCancel.mutate(approval)} className="h-9 rounded-lg bg-loss px-3 text-sm font-medium text-white">বাতিল চালু করুন</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {can["audit.read"] && (
        <Section title="অ্যাডমিন কার্যকলাপ" description="কে, কখন, কী করেছেন — সবচেয়ে নতুন উপরে।">
          {audit.isError && <AdminErrorAlert error={audit.error} onRetry={() => void audit.refetch()} compact />}
          {audit.isLoading && <ListSkeleton items={5} />}
          {audit.data?.data.length === 0 && <EmptyState title="কোনো রেকর্ড নেই" />}
          <ol className="divide-y divide-line">
            {(audit.data?.data ?? []).map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span>
                  <span className="font-medium">{auditLabel(entry.action)}</span>
                  {entry.outcome && entry.outcome !== "success" && <span className="ml-2 rounded-full bg-loss-soft px-2 text-xs text-loss">ব্যর্থ</span>}
                </span>
                <span className="text-sm text-muted">{formatDateTime(entry.created_at)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}
