"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Bell, CheckCircle2, ClipboardList, Loader2, Power, Search, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorAlert, AdminSelect, ConfirmDialog } from "@/components/admin/admin-ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { permissionsFor } from "@/lib/admin-permissions";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { formatCoinsBn, formatDateTimeBn } from "@/lib/house-profit-labels";
import type { AdminApproval, AdminRoundSummary, GameSlug } from "@/types/admin";

const ROUND_STATUS_BN: Record<string, string> = {
  betting_open: "বেট চলছে",
  betting_locked: "বেট বন্ধ",
  result_ready: "ফলাফল তৈরি",
  drawing: "ড্র চলছে",
  result_revealed: "ফলাফল প্রকাশ",
  settling: "পেআউট চলছে",
  settled: "পেআউট শেষ",
  closed: "শেষ",
  cancelled: "বাতিল",
  refunding: "ফেরত দেওয়া হচ্ছে",
  refunded: "ফেরত দেওয়া হয়েছে",
};

const AVAILABILITY_BN = [
  { value: "active", label: "চালু — প্লেয়াররা খেলতে পারবে" },
  { value: "paused", label: "বিরতি — নতুন রাউন্ড শুরু হবে না" },
  { value: "maintenance", label: "মেইনটেন্যান্স — প্লেয়ারকে রক্ষণাবেক্ষণ বার্তা দেখাবে" },
  { value: "disabled", label: "বন্ধ — গেম পুরোপুরি বন্ধ (চলতি রাউন্ড না থাকলে)" },
] as const;

const SEVERITY_BN = { critical: { label: "জরুরি", variant: "destructive" }, warning: { label: "সতর্কতা", variant: "warning" }, info: { label: "তথ্য", variant: "secondary" } } as const;
const ALERT_STATUS_BN = { open: "খোলা", acknowledged: "দেখা হয়েছে", resolved: "সমাধান হয়েছে" } as const;

const APPROVAL_PREFIX: Record<GameSlug, string> = {
  greedy: "greedy",
  "greedy-classic": "greedy_classic",
  "lucky-77": "lucky_77",
  "teen-patti": "teen_patti",
};

export function GameOpsPanel({ slug, gameName }: { slug: GameSlug; gameName: string }) {
  const ops = adminClient.gameOps(slug);
  const queryClient = useQueryClient();
  const [availability, setAvailability] = useState<(typeof AVAILABILITY_BN)[number]["value"]>("active");
  const [cancelReason, setCancelReason] = useState("");
  const [playerInput, setPlayerInput] = useState("");
  const [playerId, setPlayerId] = useState("");

  // Sections the admin has no permission for are hidden, and their data is never requested.
  const can = permissionsFor(useAdminIdentity().role);
  const rounds = useQuery({ queryKey: ["game-ops", slug, "rounds"], queryFn: () => ops.rounds("?page=1&limit=15"), refetchInterval: 10_000, enabled: can["round.read"] });
  const alerts = useQuery({ queryKey: ["game-ops", slug, "alerts"], queryFn: () => ops.alerts("?page=1&limit=20&status=open"), refetchInterval: 30_000, enabled: can["ops.read"] });
  const audit = useQuery({ queryKey: ["game-ops", slug, "audit"], queryFn: () => ops.auditLogs("?page=1&limit=15"), enabled: can["audit.read"] });
  const player = useQuery({ queryKey: ["game-ops", slug, "player", playerId], queryFn: () => ops.player(playerId), enabled: Boolean(playerId) && can["wallet.read"] });
  const cancelApprovals = useQuery({
    queryKey: ["game-ops", slug, "cancel-approvals"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    enabled: can["approval.read"] && can["round.cancel"],
    select: (result) => result.data.filter((item: AdminApproval) => item.action_type === `${APPROVAL_PREFIX[slug]}.round.cancel` && ["pending", "approved"].includes(item.status)),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["game-ops", slug] });

  const setAvail = useMutation({
    mutationFn: () => ops.setAvailability(availability),
    onSuccess: async () => { toast.success("গেমের অবস্থা বদলানো হয়েছে"); await refresh(); },
    onError: (error) => notifyAdminError(error, "অবস্থা বদলানো যায়নি"),
  });

  const cancel = useMutation({
    mutationFn: (approvalId?: string) => ops.cancelCurrentRound(cancelReason.trim() || "অ্যাডমিন প্যানেল থেকে বাতিল", approvalId),
    onSuccess: async (result) => {
      if (result?.status === "pending_approval") {
        toast.success("রাউন্ড বাতিলের অনুরোধ অনুমোদনের অপেক্ষায়", { description: `এই রাউন্ডে বেট অনেক (${formatCoinsBn(result.exposure)} কয়েন), তাই আরেকজন অ্যাডমিনের অনুমোদন লাগবে। অনুমোদনের পর এখানে “বাতিল চালু করুন” চাপুন।` });
      } else {
        toast.success("চলতি রাউন্ড বাতিল হয়েছে", { description: "সব প্লেয়ারের বেট স্বয়ংক্রিয়ভাবে ফেরত যাবে।" });
        setCancelReason("");
      }
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "রাউন্ড বাতিল হয়নি"),
  });

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) => (decision === "approve" ? adminClient.approve(id, "গেম পরিচালনা থেকে অনুমোদিত") : adminClient.reject(id, "গেম পরিচালনা থেকে বাতিল")),
    onSuccess: async () => { toast.success("সিদ্ধান্ত সেভ হয়েছে"); await refresh(); },
    onError: (error) => notifyAdminError(error),
  });

  const alertAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "acknowledge" | "resolve" }) => (action === "acknowledge" ? ops.acknowledgeAlert(id) : ops.resolveAlert(id)),
    onSuccess: async () => { toast.success("অ্যালার্ট আপডেট হয়েছে"); await refresh(); },
    onError: (error) => notifyAdminError(error),
  });

  const findPlayer = (event: FormEvent) => { event.preventDefault(); setPlayerId(playerInput.trim()); };

  return (
    <div className="space-y-6">
      <h2 className="pt-4 text-xl font-bold tracking-tight">{gameName} — গেম পরিচালনা</h2>

      <div className="grid gap-6 lg:grid-cols-2">
        {can["game.runtime.control"] && (<Card className="border-slate-200 shadow-sm">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Power className="size-5" /> গেমের অবস্থা</CardTitle><CardDescription>প্লেয়ারদের জন্য গেম চালু, বিরতি, মেইনটেন্যান্স বা বন্ধ করুন।</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <AdminSelect label="গেমের অবস্থা" value={availability} onValueChange={(value) => setAvailability(value as typeof availability)} options={AVAILABILITY_BN.map((item) => ({ value: item.value, label: item.label }))} />
            <ConfirmDialog
              trigger={<Button disabled={setAvail.isPending}>{setAvail.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} অবস্থা সেট করুন</Button>}
              title="গেমের অবস্থা বদলাবেন?"
              description={`${gameName}-এর অবস্থা হবে: ${AVAILABILITY_BN.find((item) => item.value === availability)?.label}`}
              confirmLabel="হ্যাঁ, বদলান"
              onConfirm={() => setAvail.mutateAsync().then(() => undefined).catch(() => undefined)}
            />
          </CardContent>
        </Card>)}

        {can["round.cancel"] && (<Card className="border-slate-200 shadow-sm">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Ban className="size-5 text-rose-600" /> চলতি রাউন্ড বাতিল</CardTitle><CardDescription>ফলাফল প্রকাশের আগে বাতিল করলে সব বেট প্লেয়ারকে ফেরত দেওয়া হয়। বেট বেশি হলে আরেকজন অ্যাডমিনের অনুমোদন লাগে (সুপার অ্যাডমিনের লাগে না)।</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="বাতিলের কারণ (যেমন: সার্ভারে সমস্যা, ভুল কনফিগ)" />
            <ConfirmDialog
              trigger={<Button variant="destructive" disabled={cancelReason.trim().length < 3 || cancel.isPending}>{cancel.isPending ? <Loader2 className="animate-spin" /> : <Ban />} রাউন্ড বাতিল করুন</Button>}
              title="চলতি রাউন্ড বাতিল করবেন?"
              description="এই রাউন্ডের সব বেট প্লেয়ারদের ফেরত যাবে। এটি আর ফেরানো যাবে না।"
              confirmLabel="হ্যাঁ, বাতিল করুন"
              destructive
              onConfirm={() => cancel.mutateAsync(undefined).then(() => undefined).catch(() => undefined)}
            />
            {cancelReason.trim().length < 3 && <p className="text-xs text-slate-500">কমপক্ষে ৩ অক্ষরের কারণ লিখুন।</p>}
            {(cancelApprovals.data ?? []).map((approval) => (
              <div key={approval.id} className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                <p className="font-semibold">{approval.status === "approved" ? "বাতিল অনুমোদিত — চালু করার অপেক্ষায়" : "বাতিলের অনুরোধ অনুমোদনের অপেক্ষায়"}</p>
                <p className="text-xs text-slate-600">মেয়াদ: {formatDateTimeBn(approval.expires_at)}</p>
                <div className="flex flex-wrap gap-2">
                  {approval.status === "pending" && <><Button size="sm" onClick={() => decide.mutate({ id: approval.id, decision: "approve" })}>অনুমোদন দিন</Button><Button size="sm" variant="outline" onClick={() => decide.mutate({ id: approval.id, decision: "reject" })}>বাতিল করুন</Button></>}
                  {approval.status === "approved" && <Button size="sm" variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate(approval.id)}>বাতিল চালু করুন</Button>}
                </div>
                <p className="text-xs text-slate-500">নিজের অনুরোধ নিজে অনুমোদন করা যায় না; আর অনুমোদিত বাতিল শুধু অনুরোধকারী চালু করতে পারেন।</p>
              </div>
            ))}
          </CardContent>
        </Card>)}
      </div>

      {can["round.read"] && (<Card className="border-slate-200 shadow-sm">
        <CardHeader><CardTitle className="text-lg">সাম্প্রতিক রাউন্ড</CardTitle><CardDescription>প্রতি ১০ সেকেন্ডে আপডেট হয়।</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          {rounds.isError && <AdminErrorAlert error={rounds.error} onRetry={() => void rounds.refetch()} compact />}
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2">রাউন্ড</th><th>অবস্থা</th><th>বিজয়ী</th><th className="text-right">বেট</th><th>শুরু</th><th>বাতিলের কারণ</th></tr></thead>
            <tbody>
              {(rounds.data?.data ?? []).map((round: AdminRoundSummary) => (
                <tr key={round.id} className="border-b last:border-0">
                  <td className="py-2 font-semibold">#{round.round_number}</td>
                  <td><Badge variant={round.status === "cancelled" ? "destructive" : "outline"}>{ROUND_STATUS_BN[round.status] ?? round.status}</Badge></td>
                  <td>{round.result?.winning_option?.name ?? "—"}</td>
                  <td className="text-right">{round._count.bets.toLocaleString("bn-BD")}</td>
                  <td className="text-xs text-slate-500">{formatDateTimeBn(round.betting_started_at)}</td>
                  <td className="text-xs text-slate-500">{round.cancellation_reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rounds.data && rounds.data.data.length === 0 && <p className="py-3 text-sm text-slate-500">এখনো কোনো রাউন্ড হয়নি।</p>}
        </CardContent>
      </Card>)}

      <div className="grid gap-6 lg:grid-cols-2">
        {can["ops.read"] && (<Card className="border-slate-200 shadow-sm">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Bell className="size-5 text-amber-500" /> খোলা অ্যালার্ট</CardTitle><CardDescription>সিস্টেম যে সমস্যাগুলো নিজে ধরেছে (সব গেমের)। দেখলে “দেখেছি”, সমাধান হলে “সমাধান হয়েছে” চাপুন।</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {alerts.isError && <AdminErrorAlert error={alerts.error} onRetry={() => void alerts.refetch()} compact />}
            {alerts.data && alerts.data.data.length === 0 && <p className="text-sm text-slate-500">কোনো খোলা অ্যালার্ট নেই।</p>}
            {(alerts.data?.data ?? []).map((alert) => (
              <div key={alert.id} className="space-y-1 rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2"><Badge variant={SEVERITY_BN[alert.severity].variant}>{SEVERITY_BN[alert.severity].label}</Badge><Badge variant="outline">{ALERT_STATUS_BN[alert.status]}</Badge><span className="text-xs text-slate-500">{alert.source} · {formatDateTimeBn(alert.last_seen_at)}</span></div>
                <p>{alert.message}</p>
                <div className="flex gap-2">
                  {alert.status === "open" && <Button size="sm" variant="outline" onClick={() => alertAction.mutate({ id: alert.id, action: "acknowledge" })}>দেখেছি</Button>}
                  <Button size="sm" variant="outline" onClick={() => alertAction.mutate({ id: alert.id, action: "resolve" })}>সমাধান হয়েছে</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>)}

        {can["wallet.read"] && (<Card className="border-slate-200 shadow-sm">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><UserRound className="size-5" /> প্লেয়ারের হিসাব ({gameName})</CardTitle><CardDescription>এই গেমে একজন প্লেয়ার কত বেট করেছে, কত জিতেছে, কত ফেরত পেয়েছে।</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={findPlayer} className="flex gap-2"><Input value={playerInput} onChange={(event) => setPlayerInput(event.target.value)} placeholder="প্লেয়ার আইডি" aria-label="প্লেয়ার আইডি" /><Button disabled={!playerInput.trim()}><Search /> খুঁজুন</Button></form>
            {player.isError && <AdminErrorAlert error={player.error} onRetry={() => void player.refetch()} compact />}
            {player.data && (
              <div className="grid grid-cols-2 gap-2 text-sm">
                <Info label="ওয়ালেট ব্যালান্স" value={`${formatCoinsBn(player.data.wallet?.balance)} কয়েন`} />
                <Info label="মোট বেট সংখ্যা" value={player.data.totals.bet_count.toLocaleString("bn-BD")} />
                <Info label="মোট বেট" value={`${formatCoinsBn(player.data.totals.total_bet_amount)} কয়েন`} />
                <Info label="মোট জিতেছে" value={`${formatCoinsBn(player.data.totals.total_payout)} কয়েন`} />
                <Info label="মোট ফেরত (বাতিল রাউন্ড)" value={`${formatCoinsBn(player.data.totals.total_refunded)} কয়েন`} />
              </div>
            )}
          </CardContent>
        </Card>)}
      </div>

      {can["audit.read"] && (<Card className="border-slate-200 shadow-sm">
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ClipboardList className="size-5" /> অ্যাডমিন কার্যকলাপ</CardTitle><CardDescription>সাম্প্রতিক অ্যাডমিন কাজের রেকর্ড (কে, কখন, কী)।</CardDescription></CardHeader>
        <CardContent className="space-y-1">
          {audit.isError && <AdminErrorAlert error={audit.error} onRetry={() => void audit.refetch()} compact />}
          {(audit.data?.data ?? []).map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center gap-2 border-b py-1.5 text-xs last:border-0">
              <span className="text-slate-500">{formatDateTimeBn(entry.created_at)}</span>
              <Badge variant={entry.outcome === "success" ? "outline" : "destructive"}>{entry.outcome === "success" ? "সফল" : entry.outcome ?? "—"}</Badge>
              <span className="font-mono">{entry.action}</span>
              <span className="text-slate-500">{entry.actor_role ?? ""}</span>
            </div>
          ))}
          {audit.data && audit.data.data.length === 0 && <p className="text-sm text-slate-500">কোনো রেকর্ড নেই।</p>}
        </CardContent>
      </Card>)}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-slate-200 p-2"><p className="text-xs text-slate-500">{label}</p><p className="font-semibold">{value}</p></div>;
}
