"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { EmptyState, ListSkeleton, Section } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatDateTime, formatRelative } from "@/lib/admin-format";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { GAME_NAMES_BN, PROFIT_FIELDS_BN } from "@/lib/house-profit-labels";
import type { AdminApproval, HouseProfitGameCode, HouseProfitSettings } from "@/types/admin";
import { invalidateHouseProfit } from "./settings-form";

const describeChanges = (before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined): string[] => {
  if (!after) return [];
  if (after.reset_to_default === true) return ["ডিফল্ট সেটিংয়ে ফেরানো"];
  return (Object.keys(PROFIT_FIELDS_BN) as Array<keyof HouseProfitSettings>)
    .filter((key) => before && after[key] !== undefined && String(before[key]) !== String(after[key]))
    .map((key) => `${PROFIT_FIELDS_BN[key].label}: ${String(before?.[key] ?? "—")} → ${String(after[key])}`);
};

function Approvals() {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const approvals = useQuery({
    queryKey: ["house-profit-approvals"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    select: (result) => result.data.filter((item: AdminApproval) => item.action_type === "house_profit.update" && ["pending", "approved"].includes(item.status)),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) => (decision === "approve" ? adminClient.approve(id, "লাভ-লস পেজ থেকে অনুমোদিত") : adminClient.reject(id, "লাভ-লস পেজ থেকে বাতিল")),
    onSuccess: async (_data, variables) => {
      toast.success(variables.decision === "approve" ? "অনুমোদন দিয়েছেন" : "অনুরোধ বাতিল করেছেন");
      await invalidateHouseProfit(queryClient);
    },
    onError: (error) => notifyAdminError(error),
  });
  const apply = useMutation({
    mutationFn: (id: string) => adminClient.houseProfit.applyApproved(id),
    onSuccess: async () => {
      toast.success("নতুন নিয়ম চালু হয়েছে", { description: "পরের রাউন্ড থেকে কাজ করবে।" });
      await invalidateHouseProfit(queryClient);
    },
    onError: (error) => notifyAdminError(error, "চালু করা যায়নি"),
  });

  return (
    <Section title="অপেক্ষমাণ অনুরোধ" description="অনুরোধকারী নিজে অনুমোদন দিতে পারেন না। অনুমোদনের পর অনুরোধকারী “চালু করুন” চাপলে নতুন নিয়ম কার্যকর হয়।">
      {approvals.isError && <AdminErrorAlert error={approvals.error} onRetry={() => void approvals.refetch()} compact />}
      {approvals.isLoading && <ListSkeleton items={2} />}
      {approvals.data && approvals.data.length === 0 && <EmptyState title="কোনো অনুরোধ অপেক্ষায় নেই" description="নতুন কোনো পরিবর্তনের অনুরোধ এলে এখানে দেখাবে।" />}
      <ul className="space-y-3">
        {(approvals.data ?? []).map((approval) => {
          const payload = approval.payload as { game_code?: HouseProfitGameCode; previous?: Record<string, unknown>; config?: Record<string, unknown> | null; reset_to_default?: boolean; reason?: string };
          const mine = approval.requested_by_admin_id === identity.id;
          const changes = describeChanges(payload.previous, payload.reset_to_default ? { reset_to_default: true } : payload.config);
          return (
            <li key={approval.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={approval.status === "approved" ? "rounded-full bg-ledger-soft px-2.5 py-0.5 text-sm font-medium text-ledger" : "rounded-full bg-coin-soft px-2.5 py-0.5 text-sm font-medium text-coin"}>
                  {approval.status === "approved" ? "অনুমোদিত — চালু করার অপেক্ষায়" : "অনুমোদনের অপেক্ষায়"}
                </span>
                <span className="font-semibold">{GAME_NAMES_BN[payload.game_code ?? "default"]}</span>
                {mine && <span className="text-sm text-muted">· আপনার অনুরোধ</span>}
                <span className="text-sm text-muted">· {formatRelative(approval.created_at)}</span>
              </div>
              {payload.reason && <p className="mt-2">“{payload.reason}”</p>}
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-muted">{changes.length ? changes.map((line) => <li key={line}>{line}</li>) : <li>কোনো মান বদলায়নি</li>}</ul>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {approval.status === "pending" && !mine && hasAdminPermission(identity.role, "approval.decide") && (
                  <>
                    <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: approval.id, decision: "approve" })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-ledger px-4 font-medium text-white disabled:opacity-40">
                      <CheckCircle2 className="size-4" /> অনুমোদন দিন
                    </button>
                    <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: approval.id, decision: "reject" })} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 disabled:opacity-40">
                      <XCircle className="size-4" /> বাতিল করুন
                    </button>
                  </>
                )}
                {approval.status === "pending" && mine && <p className="text-sm text-muted">অন্য একজন অ্যাডমিনের অনুমোদনের অপেক্ষায়।</p>}
                {approval.status === "approved" && mine && (
                  <button type="button" disabled={apply.isPending} onClick={() => apply.mutate(approval.id)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 font-medium text-white disabled:opacity-40">
                    {apply.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} চালু করুন
                  </button>
                )}
                {approval.status === "approved" && !mine && <p className="text-sm text-muted">অনুরোধকারী “চালু করুন” চাপলে কার্যকর হবে।</p>}
                <span className="ml-auto text-sm text-muted">মেয়াদ {formatDateTime(approval.expires_at)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function History({ game }: { game: HouseProfitGameCode }) {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const canManage = hasAdminPermission(identity.role, "house_profit.manage");
  const history = useQuery({ queryKey: ["house-profit-history", game], queryFn: () => adminClient.houseProfit.history(game) });
  const restore = useMutation({
    mutationFn: (auditId: string) => adminClient.houseProfit.requestRestore(game, auditId, "আগের সেটিংয়ে ফেরত"),
    onSuccess: async (result) => {
      toast.success(result.status === "applied" ? "আগের নিয়ম আবার চালু হয়েছে" : "আগের নিয়মে ফেরানোর অনুরোধ পাঠানো হয়েছে");
      await invalidateHouseProfit(queryClient);
    },
    onError: (error) => notifyAdminError(error),
  });

  return (
    <Section title={`পরিবর্তনের ইতিহাস — ${GAME_NAMES_BN[game]}`} description="কে কখন কী বদলেছেন। কোনো পরিবর্তনের আগের অবস্থায় ফিরতে “আগের নিয়মে ফেরান” চাপুন।">
      {history.isError && <AdminErrorAlert error={history.error} onRetry={() => void history.refetch()} compact />}
      {history.isLoading && <ListSkeleton />}
      {history.data && history.data.length === 0 && <EmptyState title="এখনো কোনো পরিবর্তন হয়নি" />}
      <ol className="relative space-y-4 border-l border-line pl-5">
        {(history.data ?? []).map((entry) => {
          const applied = entry.action === "house_profit.config.updated";
          return (
            <li key={entry.id} className="relative">
              <span className={applied ? "absolute -left-[26px] top-1.5 size-3 rounded-full border-2 border-white bg-ledger" : "absolute -left-[26px] top-1.5 size-3 rounded-full border-2 border-white bg-line"} aria-hidden="true" />
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{applied ? "চালু হয়েছে" : "অনুরোধ করা হয়েছে"}</span>
                <span className="text-sm text-muted">{entry.admin_user?.display_name || entry.admin_user?.email || "অজানা অ্যাডমিন"} · {formatDateTime(entry.created_at)}</span>
              </div>
              <ul className="mt-1 list-disc pl-5 text-sm text-muted">{describeChanges(entry.old_values, entry.new_values).map((line) => <li key={line}>{line}</li>)}</ul>
              {applied && canManage && (
                <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(entry.id)} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm disabled:opacity-40">
                  <RotateCcw className="size-4" /> আগের নিয়মে ফেরান
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export function ApprovalsAndHistory({ game }: { game: HouseProfitGameCode }) {
  const canSeeApprovals = hasAdminPermission(useAdminIdentity().role, "approval.read");
  return (
    <div className="space-y-6">
      {canSeeApprovals && <Approvals />}
      <History game={game} />
    </div>
  );
}
