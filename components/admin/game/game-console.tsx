"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Loader2, Pause, Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { PageHeader, PageSkeleton, ProfitLoss, StatCard, UrlTabs, type TabItem } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatPct } from "@/lib/admin-format";
import { isGameApprovalExempt, permissionsFor } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type { GameSlug } from "@/types/admin";
import { GAME_DESCRIPTORS } from "./descriptors";
import { RUNTIME_STATUS_BN, ROUND_STATUS_BN } from "./shared";
import { AlertsTab, HistoryTab, RoundsTab } from "./ops-tabs";
import { SettingsTab } from "./settings-tab";
import { SummaryTab } from "./summary-tab";
import { SpecialRoundsTab } from "./special-rounds-tab";

/** One console for every game: status and controls on top, details in tabs. */
export function GameConsole({ slug }: { slug: GameSlug }) {
  const game = GAME_DESCRIPTORS[slug];
  const identity = useAdminIdentity();
  const can = permissionsFor(identity.role);
  const queryClient = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  const runtime = useQuery({ queryKey: ["admin", slug, "runtime"], queryFn: game.client.runtime, refetchInterval: 5_000 });
  const today = useQuery({
    queryKey: ["house-profit-overview", "daily"],
    queryFn: () => adminClient.houseProfit.overview("daily"),
    refetchInterval: 30_000,
    enabled: can["game.read"],
    select: (data) => data.games.find((row) => row.game_code === game.profitCode),
  });

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["admin", slug] }), queryClient.invalidateQueries({ queryKey: ["game-ops", slug] })]);

  const toggle = useMutation({
    mutationFn: (next: "resume" | "pause") => (next === "resume" ? game.client.resume() : game.client.pause()),
    onSuccess: async (_data, next) => {
      toast.success(next === "resume" ? `${game.name} চালু হয়েছে` : `${game.name} বিরতিতে গেছে`, {
        description: next === "pause" ? "চলতি রাউন্ড নিরাপদে শেষ হবে, নতুন রাউন্ড শুরু হবে না।" : undefined,
      });
      await refresh();
    },
    onError: (error) => notifyAdminError(error),
  });

  const cancel = useMutation({
    mutationFn: () => adminClient.gameOps(slug).cancelCurrentRound(reason.trim()),
    onSuccess: async (result) => {
      if (result?.status === "pending_approval") {
        toast.success("বাতিলের অনুরোধ পাঠানো হয়েছে", { description: `এই রাউন্ডে ${formatCoins(result.exposure)} কয়েন বেট আছে, তাই আরেকজন অ্যাডমিনের অনুমোদন লাগবে। “ইতিহাস” ট্যাবে দেখুন।` });
      } else {
        toast.success("রাউন্ড বাতিল হয়েছে", { description: "সব প্লেয়ারের বেট স্বয়ংক্রিয়ভাবে ফেরত যাবে।" });
      }
      setCancelOpen(false);
      setReason("");
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "রাউন্ড বাতিল হয়নি"),
  });

  if (runtime.isLoading) return <PageSkeleton />;
  if (runtime.isError || !runtime.data) {
    return (
      <div>
        <PageHeader title={game.name} />
        <AdminErrorAlert error={runtime.error} onRetry={() => void runtime.refetch()} />
      </div>
    );
  }

  const rt = runtime.data;
  const status = RUNTIME_STATUS_BN[rt.status] ?? { label: rt.status, tone: "warn" as const };
  const round = rt.current_round;
  const canControl = can["game.runtime.control"];

  const tabs: TabItem[] = [
    { value: "summary", label: "সারাংশ", content: <SummaryTab game={game} runtime={rt} /> },
    { value: "settings", label: "সেটিং", content: <SettingsTab game={game} activeConfigId={rt.active_config_version_id} /> },
    ...(can["round.read"] ? [{ value: "rounds", label: "রাউন্ড", content: <RoundsTab slug={slug} /> }] : []),
    ...(slug === "greedy" || slug === "greedy-classic" ? [{ value: "special", label: "স্পেশাল রাউন্ড", content: <SpecialRoundsTab game={slug} /> }] : []),
    ...(can["ops.read"] ? [{ value: "alerts", label: "অ্যালার্ট", content: <AlertsTab slug={slug} /> }] : []),
    ...(can["audit.read"] || can["approval.read"] ? [{ value: "history", label: "ইতিহাস", content: <HistoryTab game={game} /> }] : []),
  ];

  return (
    <div>
      <PageHeader
        title={game.name}
        description="গেম চালু বা বিরতি দিন, সেটিং বদলান আর প্রতিটি রাউন্ড দেখুন।"
        actions={
          canControl ? (
            <>
              {rt.status === "running" ? (
                <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate("pause")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 font-medium disabled:opacity-40">
                  {toggle.isPending ? <Loader2 className="size-4 animate-spin" /> : <Pause className="size-4" />} বিরতি দিন
                </button>
              ) : (
                <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate("resume")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-ledger px-4 font-medium text-white disabled:opacity-40">
                  {toggle.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} চালু করুন
                </button>
              )}
              {can["round.cancel"] && round && (
                <button type="button" onClick={() => setCancelOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-loss/40 bg-white px-4 font-medium text-loss">
                  <Ban className="size-4" /> রাউন্ড বাতিল
                </button>
              )}
            </>
          ) : null
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="গেমের অবস্থা"
          value={<span className={cn(status.tone === "ok" && "text-ledger", status.tone === "warn" && "text-coin", status.tone === "bad" && "text-loss")}>{status.label}</span>}
          hint={rt.status === "running" ? "নতুন রাউন্ড নিজে থেকে শুরু হচ্ছে" : "নতুন রাউন্ড শুরু হচ্ছে না"}
          tone={status.tone === "bad" ? "loss" : status.tone === "warn" ? "warn" : "neutral"}
        />
        <StatCard label="চালু সেটিং" value={rt.active_config_version ? `ভার্সন ${rt.active_config_version.version}` : "নেই"} hint={rt.active_config_version ? "প্লেয়াররা এই সেটিংয়ে খেলছে" : "“সেটিং” ট্যাব থেকে একটি পাবলিশ করুন"} tone={rt.active_config_version ? "neutral" : "warn"} />
        <StatCard label="চলতি রাউন্ড" value={round ? `#${round.round_number}` : "নেই"} hint={round ? ROUND_STATUS_BN[round.status] ?? round.status : "এখন কোনো রাউন্ড চলছে না"} />
        <StatCard
          label="আজ কোম্পানির লাভ"
          value={today.data ? <ProfitLoss value={today.data.house_profit} /> : "—"}
          hint={today.data ? (today.data.bets > 0 ? `বেটের ${formatPct(today.data.house_kept_pct)} রেখেছে (লক্ষ্য ${formatPct(today.data.target_pct)})` : "আজ এখনো কোনো বেট হয়নি") : undefined}
          tone={today.data && today.data.house_profit.startsWith("-") ? "loss" : "neutral"}
        />
      </div>

      <UrlTabs tabs={tabs} />

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="admin-console">
          <DialogHeader>
            <DialogTitle>রাউন্ড #{round?.round_number} বাতিল করবেন?</DialogTitle>
            <DialogDescription>
              এই রাউন্ডের সব বেট প্লেয়ারদের ফেরত যাবে। ফলাফল প্রকাশের পরে বাতিল করা যায় না।
              {!isGameApprovalExempt(identity.role) && " বেট বেশি হলে আরেকজন অ্যাডমিনের অনুমোদন লাগবে।"}
            </DialogDescription>
          </DialogHeader>
          <label htmlFor="cancel-reason" className="font-medium">কারণ</label>
          <Textarea id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="যেমন: সার্ভারে সমস্যা, ভুল সেটিং" />
          <DialogFooter>
            <button type="button" onClick={() => setCancelOpen(false)} className="h-10 rounded-xl border border-line px-4">ফিরে যান</button>
            <button type="button" disabled={reason.trim().length < 3 || cancel.isPending} onClick={() => cancel.mutate()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-loss px-4 font-medium text-white disabled:opacity-40">
              {cancel.isPending ? <Loader2 className="size-4 animate-spin" /> : <Ban className="size-4" />} হ্যাঁ, বাতিল করুন
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
