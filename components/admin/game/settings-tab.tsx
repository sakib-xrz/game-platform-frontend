"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Pencil, Rocket, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { EmptyState, Section, SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatDateTime, formatRelative } from "@/lib/admin-format";
import { isGameApprovalExempt, permissionsFor } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type { AdminApproval } from "@/types/admin";
import type { AnyConfig, GameDescriptor } from "./descriptors";
import { CONFIG_STATUS_BN } from "./shared";
import { TimingSummary } from "./round-timing";
import { timingFields, type RoundTiming } from "@/lib/round-timing";

export function SettingsTab({ game, activeConfigId }: { game: GameDescriptor; activeConfigId: string | null }) {
  const identity = useAdminIdentity();
  const can = permissionsFor(identity.role);
  const canEdit = can["game.config.draft.create"];
  const canPublish = can["game.config.publish"];
  const instant = isGameApprovalExempt(identity.role);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AnyConfig | null>(null);
  const [publishing, setPublishing] = useState<AnyConfig | null>(null);

  const configs = useQuery({ queryKey: ["admin", game.slug, "configs"], queryFn: game.client.configs });
  const approvals = useQuery({
    queryKey: ["admin", "approvals", game.slug],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    enabled: can["approval.read"],
    select: (result) => result.data.filter((item: AdminApproval) => item.action_type === `${game.approvalPrefix}.config.publish` && ["pending", "approved"].includes(item.status)),
  });

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["admin", game.slug] }), queryClient.invalidateQueries({ queryKey: ["admin", "approvals"] })]);

  const publish = useMutation({
    mutationFn: (id: string) => game.client.publish(id),
    onSuccess: async (data) => {
      toast.success((data as { approval_id?: string })?.approval_id ? "পাবলিশের অনুরোধ পাঠানো হয়েছে" : "সেটিং পাবলিশ হয়েছে", {
        description: (data as { approval_id?: string })?.approval_id ? "আরেকজন অ্যাডমিন অনুমোদন দিলে নিচে “চালু করুন” চাপুন।" : "পরের রাউন্ড থেকে প্লেয়াররা নতুন সেটিং পাবে।",
      });
      setPublishing(null);
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "পাবলিশ হয়নি"),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) => (decision === "approve" ? adminClient.approve(id, `${game.name} সেটিং থেকে অনুমোদিত`) : adminClient.reject(id, `${game.name} সেটিং থেকে বাতিল`)),
    onSuccess: async (_data, variables) => {
      toast.success(variables.decision === "approve" ? "অনুমোদন দিয়েছেন" : "অনুরোধ বাতিল করেছেন");
      await refresh();
    },
    onError: (error) => notifyAdminError(error),
  });
  const apply = useMutation({
    mutationFn: (id: string) => game.client.publishApproved(id),
    onSuccess: async () => {
      toast.success("অনুমোদিত সেটিং এখন চালু");
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "চালু করা যায়নি"),
  });

  async function save(payload: unknown) {
    if (!editing) return;
    const timingChanged = timingFields.some(({ name }) => editing[name] !== (payload as RoundTiming)[name]);
    if (editing.status === "published" && (timingChanged || game.slug === "lucky-77")) {
      const latest = (await game.client.configs()).find((item) => item.status === "published");
      if (!latest || latest.id !== editing.id || latest.updated_at !== editing.updated_at) {
        await refresh();
        throw new Error("চালু সেটিং বদলেছে। আবার খুলে দেখুন।");
      }
      const draft = await game.client.createConfig(payload as never);
      setEditing(null);
      if (canPublish) setPublishing(draft);
      else toast.success("নতুন ড্রাফট সেভ হয়েছে");
      await refresh();
      return;
    }
    await game.client.updateConfig(editing.id, payload as never);
    toast.success(editing.status === "published" ? "চালু সেটিং আপডেট হয়েছে" : "ড্রাফট সেভ হয়েছে");
    setEditing(null);
    await refresh();
  }

  const Editor = game.editor;

  return (
    <div className="space-y-6">
      <Section title="সেটিং ভার্সন" description={`প্রতিটি ভার্সনে সময়, বেটের সীমা, ${game.optionWord} আর চিপ থাকে। প্লেয়াররা শুধু “চালু আছে” ভার্সনে খেলে।`}>
        {configs.isError && <AdminErrorAlert error={configs.error} onRetry={() => void configs.refetch()} compact />}
        {!configs.data && !configs.isError && <SkeletonBlock className="h-40 w-full" />}
        {configs.data?.length === 0 && <EmptyState title="এখনো কোনো সেটিং নেই" />}
        <ul className="grid gap-3 md:grid-cols-2">
          {(configs.data ?? []).map((config) => {
            const live = config.id === activeConfigId;
            return (
              <li key={config.id} className={cn("rounded-xl border p-4", live ? "border-ledger/40 bg-ledger-soft/40" : "border-line")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold">ভার্সন {config.version}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-sm font-medium", live ? "bg-ledger text-white" : config.status === "draft" ? "bg-coin-soft text-coin" : "bg-paper text-muted")}>
                    {live ? "চালু সেটিং" : CONFIG_STATUS_BN[config.status] ?? config.status}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <TimingSummary config={config} />
                  <div><dt className="text-muted">বেটের সীমা</dt><dd>{formatCoins(config.min_bet)} – {formatCoins(config.max_single_bet)}</dd></div>
                  <div><dt className="text-muted">{game.optionWord}</dt><dd>{config.options.filter((item) => item.is_enabled).length}টি চালু</dd></div>
                  <div><dt className="text-muted">চিপ</dt><dd>{config.chip_values.filter((item) => item.is_enabled).length}টি</dd></div>
                </dl>
                <p className="mt-2 text-sm text-muted">{game.mathSummary(config)}</p>
                {config.notes && <p className="mt-2 text-sm">নোট: {config.notes}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing(config)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm">
                    <Pencil className="size-4" /> {canEdit ? "দেখুন ও বদলান" : "দেখুন"}
                  </button>
                  {config.status === "draft" && canPublish && (
                    <button type="button" onClick={() => setPublishing(config)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-sm font-medium text-white">
                      <Rocket className="size-4" /> পাবলিশ করুন
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      {can["approval.read"] && (approvals.data?.length ?? 0) > 0 && (
        <Section title="পাবলিশের অপেক্ষমাণ অনুরোধ" description="অনুরোধকারী নিজে অনুমোদন দিতে পারেন না। অনুমোদনের পর অনুরোধকারী “চালু করুন” চাপলে নতুন সেটিং কার্যকর হয়।">
          <ul className="space-y-3">
            {(approvals.data ?? []).map((approval) => {
              const mine = approval.requested_by_admin_id === identity.id;
              const version = (approval.payload as { version?: number }).version;
              return (
                <li key={approval.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold">ভার্সন {version} পাবলিশ</p>
                    <p className="text-sm text-muted">{approval.status === "approved" ? "অনুমোদিত" : "অনুমোদনের অপেক্ষায়"} · {formatRelative(approval.created_at)} · মেয়াদ {formatDateTime(approval.expires_at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {approval.status === "pending" && !mine && can["approval.decide"] && (
                      <>
                        <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: approval.id, decision: "approve" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ledger px-3 text-sm font-medium text-white"><CheckCircle2 className="size-4" /> অনুমোদন দিন</button>
                        <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: approval.id, decision: "reject" })} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"><XCircle className="size-4" /> বাতিল</button>
                      </>
                    )}
                    {approval.status === "pending" && mine && <span className="text-sm text-muted">আরেকজন অ্যাডমিনের অপেক্ষায়</span>}
                    {approval.status === "approved" && mine && (
                      <button type="button" disabled={apply.isPending} onClick={() => apply.mutate(approval.id)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-sm font-medium text-white"><Rocket className="size-4" /> চালু করুন</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Sheet open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <SheetContent side="right" className="admin-console w-full overflow-y-auto sm:max-w-4xl">
          <SheetHeader className="px-5 pt-5">
            <SheetTitle className="text-lg text-navy">ভার্সন {editing?.version} {canEdit ? "বদলান" : "দেখুন"}</SheetTitle>
            <SheetDescription className="text-muted">
              {editing?.status === "published" ? "সময় বদলালে নতুন ড্রাফট তৈরি হবে। পাবলিশের পর পরের রাউন্ডে নতুন সময় চালু হবে।" : "ড্রাফট সেভ করে তারপর পাবলিশ করুন।"}
            </SheetDescription>
          </SheetHeader>
          {editing && (
            <div className="px-5 pb-8">
              <Editor config={editing} readOnly={!canEdit || !["published", "draft"].includes(editing.status)} submitLabel={editing.status === "published" ? "পরিবর্তন সেভ করুন" : "ড্রাফট সেভ করুন"} onSave={save} />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(publishing)} onOpenChange={(open) => { if (!open) setPublishing(null); }}>
        <DialogContent className="admin-console">
          <DialogHeader>
            <DialogTitle>ভার্সন {publishing?.version} পাবলিশ করবেন?</DialogTitle>
            <DialogDescription>
              {instant ? "পরের রাউন্ড থেকে প্লেয়াররা এই সেটিংয়ে খেলবে।" : "আরেকজন অ্যাডমিনের অনুমোদনের পর আপনি চালু করতে পারবেন।"}
            </DialogDescription>
          </DialogHeader>
          {publishing && <dl className="grid grid-cols-2 gap-3 text-sm"><TimingSummary config={publishing} /></dl>}
          {publishing && <p className="rounded-xl bg-paper p-3 text-sm">{game.mathSummary(publishing)}</p>}
          <DialogFooter>
            <button type="button" onClick={() => setPublishing(null)} className="h-10 rounded-xl border border-line px-4">ফিরে যান</button>
            <button type="button" disabled={publish.isPending} onClick={() => publishing && publish.mutate(publishing.id)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 font-medium text-white disabled:opacity-40">
              {publish.isPending ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
              {instant ? "পাবলিশ করুন" : "অনুমোদনের জন্য পাঠান"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
