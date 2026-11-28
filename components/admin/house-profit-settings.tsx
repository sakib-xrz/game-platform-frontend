"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, History, Loader2, RotateCcw, Send, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AdminErrorAlert, AdminSelect } from "@/components/admin/admin-ui";
import { adminClient } from "@/lib/admin-client";
import { adminFieldErrors, notifyAdminError } from "@/lib/admin-error-notify";
import {
  BIG_WINS_OPTIONS_BN,
  GAME_CODES,
  GAME_NAMES_BN,
  PROFIT_FIELDS_BN,
  PROFIT_FIELD_GROUPS,
  SOURCE_LABELS_BN,
  formatCoinsBn,
  formatDateTimeBn,
  validateProfitSettings,
} from "@/lib/house-profit-labels";
import { hasAdminPermission, isApprovalExempt } from "@/lib/admin-permissions";
import type { AdminApproval, HouseProfitGameCode, HouseProfitSettings } from "@/types/admin";

const ACTION = "house_profit.update";

const describeChanges = (before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined): string[] => {
  if (!after) return [];
  if (after.reset_to_default === true) return ["ডিফল্ট সেটিংয়ে ফিরিয়ে নেওয়া"];
  return Object.keys(PROFIT_FIELDS_BN)
    .filter((key) => before && String(before[key]) !== String(after[key]))
    .map((key) => `${PROFIT_FIELDS_BN[key as keyof HouseProfitSettings].label}: ${String(before?.[key] ?? "—")} → ${String(after[key])}`);
};

export function HouseProfitSettingsCard() {
  const queryClient = useQueryClient();
  const [game, setGame] = useState<HouseProfitGameCode>("default");
  const [form, setForm] = useState<HouseProfitSettings | null>(null);
  const [reason, setReason] = useState("");
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const session = useQuery({ queryKey: ["admin", "session"], queryFn: adminClient.session, staleTime: 60_000 });
  const canManage = session.data ? hasAdminPermission(session.data.identity.role, "house_profit.manage") : false;
  const myId = session.data?.identity.id;
  const instant = isApprovalExempt(session.data?.identity.role);

  const config = useQuery({ queryKey: ["house-profit-config", game], queryFn: () => adminClient.houseProfit.config(game) });
  const history = useQuery({ queryKey: ["house-profit-history", game], queryFn: () => adminClient.houseProfit.history(game) });
  const approvals = useQuery({
    queryKey: ["house-profit-approvals"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    select: (result) => result.data.filter((item) => item.action_type === ACTION && ["pending", "approved"].includes(item.status)),
  });

  // Reset the form whenever fresh server data arrives (adjust state during render).
  const [loadedFrom, setLoadedFrom] = useState<unknown>(null);
  if (config.data && config.data !== loadedFrom) {
    setLoadedFrom(config.data);
    setForm(config.data.config);
    setServerFieldErrors({});
  }

  const errors = useMemo(() => (form ? validateProfitSettings(form) : {}), [form]);
  const changed = useMemo(() => {
    if (!form || !config.data) return {} as Partial<HouseProfitSettings>;
    return Object.fromEntries(
      (Object.keys(form) as Array<keyof HouseProfitSettings>)
        .filter((key) => String(form[key]) !== String(config.data!.config[key]))
        .map((key) => [key, form[key]]),
    ) as Partial<HouseProfitSettings>;
  }, [form, config.data]);
  const hasChanges = Object.keys(changed).length > 0;
  const hasErrors = Object.keys(errors).length > 0;
  const reasonOk = reason.trim().length >= 3;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["house-profit-config"] }),
      queryClient.invalidateQueries({ queryKey: ["house-profit-history"] }),
      queryClient.invalidateQueries({ queryKey: ["house-profit-approvals"] }),
      queryClient.invalidateQueries({ queryKey: ["house-profit-overview"] }),
    ]);
  };

  const submit = useMutation({
    mutationFn: (payload: { config?: Partial<HouseProfitSettings>; reset_to_default?: boolean }) =>
      adminClient.houseProfit.requestUpdate(game, { ...payload, reason: reason.trim() }),
    onSuccess: async (result) => {
      if (result.status === "applied") toast.success("নতুন সেটিং চালু হয়েছে", { description: "সুপার অ্যাডমিন হিসেবে অনুমোদন লাগেনি। পরের রাউন্ড থেকে নতুন নিয়ম কাজ করবে।" });
      else toast.success("পরিবর্তনের অনুরোধ পাঠানো হয়েছে", { description: "আরেকজন অ্যাডমিন অনুমোদন দিলে নিচের “অপেক্ষমাণ অনুরোধ” থেকে “চালু করুন” চাপুন।" });
      setReason("");
      await refresh();
    },
    onError: (error) => {
      setServerFieldErrors(adminFieldErrors(error));
      notifyAdminError(error, "অনুরোধ পাঠানো যায়নি");
    },
  });

  const decide = useMutation({
    mutationFn: ({ approval, decision }: { approval: AdminApproval; decision: "approve" | "reject" }) =>
      decision === "approve" ? adminClient.approve(approval.id, "লাভ-লস প্যানেল থেকে অনুমোদিত") : adminClient.reject(approval.id, "লাভ-লস প্যানেল থেকে বাতিল"),
    onSuccess: async (_data, variables) => {
      toast.success(variables.decision === "approve" ? "অনুমোদন দেওয়া হয়েছে" : "অনুরোধ বাতিল করা হয়েছে");
      await refresh();
    },
    onError: (error) => notifyAdminError(error),
  });

  const apply = useMutation({
    mutationFn: (approvalId: string) => adminClient.houseProfit.applyApproved(approvalId),
    onSuccess: async () => {
      toast.success("নতুন সেটিং চালু হয়েছে", { description: "পরের রাউন্ড থেকে নতুন নিয়ম কাজ করবে।" });
      await refresh();
    },
    onError: (error) => notifyAdminError(error, "চালু করা যায়নি"),
  });

  const restore = useMutation({
    mutationFn: (auditId: string) => adminClient.houseProfit.requestRestore(game, auditId, reason.trim() || "আগের সেটিংয়ে ফেরত"),
    onSuccess: async (result) => {
      if (result.status === "applied") toast.success("আগের সেটিং আবার চালু হয়েছে");
      else toast.success("আগের সেটিংয়ে ফেরানোর অনুরোধ পাঠানো হয়েছে", { description: "অনুমোদনের পর “চালু করুন” চাপুন।" });
      await refresh();
    },
    onError: (error) => notifyAdminError(error),
  });

  const set = <K extends keyof HouseProfitSettings>(key: K, value: HouseProfitSettings[K]) => {
    setForm((current) => {
      if (!current) return current;
      const next = { ...current, [key]: value };
      // Keep house % + player % at 100 automatically.
      if (key === "target_house_profit_pct" && typeof value === "number") next.target_player_rtp_pct = Number((100 - value).toFixed(2));
      if (key === "target_player_rtp_pct" && typeof value === "number") next.target_house_profit_pct = Number((100 - value).toFixed(2));
      return next;
    });
  };

  const renderField = (key: keyof HouseProfitSettings) => {
    if (!form) return null;
    const meta = PROFIT_FIELDS_BN[key];
    const error = errors[key] ?? serverFieldErrors[key];
    const value = form[key];
    const id = `hp-${key}`;
    return (
      <div key={key} className="space-y-1.5 rounded-lg border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={id} className="text-sm font-semibold text-slate-900">{meta.label}{meta.unit ? <span className="ml-1 font-normal text-slate-500">({meta.unit})</span> : null}</Label>
          {typeof value === "boolean" && <Switch id={id} checked={value} disabled={!canManage} onCheckedChange={(checked) => set(key, checked as never)} />}
        </div>
        {key === "big_wins_mode" ? (
          <AdminSelect label={meta.label} value={String(value)} disabled={!canManage} onValueChange={(next) => set(key, next as never)} options={BIG_WINS_OPTIONS_BN.map((item) => ({ value: item.value, label: item.label }))} />
        ) : typeof value === "boolean" ? null : (
          <Input
            id={id}
            inputMode={typeof value === "string" ? "numeric" : "decimal"}
            type={typeof value === "string" ? "text" : "number"}
            min={meta.min}
            max={meta.max}
            step={meta.step}
            disabled={!canManage}
            value={typeof value === "string" ? value : Number.isFinite(value) ? value : ""}
            aria-invalid={Boolean(error)}
            onChange={(event) => set(key, (typeof value === "string" ? event.target.value.replace(/[^\d]/g, "") : event.target.value === "" ? Number.NaN : Number(event.target.value)) as never)}
          />
        )}
        {typeof value === "string" && !error && <p className="text-xs text-slate-500">= {formatCoinsBn(value)} কয়েন</p>}
        <p className="text-xs leading-relaxed text-slate-500">{meta.help}</p>
        {key === "anti_profit_exit_enabled" && value === true && (
          <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">সতর্কতা: প্লেয়ারকে না জানিয়ে তার জয় আটকানো অনেক দেশে আইনত ঝুঁকিপূর্ণ। আপনার এলাকার নিয়ম জেনে তবেই চালু রাখুন।</p>
        )}
        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
      </div>
    );
  };

  const pending = approvals.data ?? [];

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg"><ShieldAlert className="size-5 text-indigo-600" /> লাভ-লসের নিয়ম</CardTitle>
              <CardDescription>{instant ? "আপনি সুপার অ্যাডমিন — সেভ করলেই সাথে সাথে চালু হবে, কারো অনুমোদন লাগবে না।" : "প্রতিটি পরিবর্তন আরেকজন অ্যাডমিনের অনুমোদনের পর চালু হয়।"} চালু হলে পরের রাউন্ড থেকে কাজ করে।</CardDescription>
            </div>
            <div className="w-full md:w-72">
              <AdminSelect label="গেম বেছে নিন" value={game} onValueChange={(next) => setGame(next as HouseProfitGameCode)} options={GAME_CODES.map((code) => ({ value: code, label: GAME_NAMES_BN[code] }))} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {config.isError && <AdminErrorAlert error={config.error} onRetry={() => void config.refetch()} compact />}
          {config.isLoading && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> সেটিং লোড হচ্ছে…</p>}
          {config.data && form && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={config.data.source === "game" ? "default" : "secondary"}>{SOURCE_LABELS_BN[config.data.source].label}</Badge>
                <span className="text-slate-500">{SOURCE_LABELS_BN[config.data.source].hint}</span>
                {config.data.updated_at && <span className="text-slate-400">· শেষ পরিবর্তন: {formatDateTimeBn(config.data.updated_at)}</span>}
              </div>
              {!canManage && session.data && (
                <Alert><AlertTitle>শুধু দেখার অনুমতি</AlertTitle><AlertDescription>আপনার ভূমিকায় এই সেটিং বদলানোর অনুমতি নেই। বদলাতে সুপার অ্যাডমিনকে বলুন।</AlertDescription></Alert>
              )}
              {PROFIT_FIELD_GROUPS.map((group) => (
                <section key={group.title} className="space-y-2">
                  <div><h3 className="text-sm font-bold text-slate-900">{group.title}</h3><p className="text-xs text-slate-500">{group.description}</p></div>
                  <div className="grid gap-3 md:grid-cols-2">{group.fields.map(renderField)}</div>
                </section>
              ))}
              {canManage && (
                <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-4">
                  <Label htmlFor="hp-reason" className="font-semibold">পরিবর্তনের কারণ (অনুমোদনকারী এটি দেখবেন)</Label>
                  <Textarea id="hp-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="যেমন: গত সপ্তাহে লস বেশি হয়েছে, তাই দৈনিক সীমা কমানো হচ্ছে" />
                  {hasErrors && <p className="text-xs font-medium text-rose-600">লাল চিহ্নিত ঘরগুলো ঠিক না করা পর্যন্ত পাঠানো যাবে না।</p>}
                  {!hasChanges && <p className="text-xs text-slate-500">কোনো ঘর এখনো বদলানো হয়নি।</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={!hasChanges || hasErrors || !reasonOk || submit.isPending} onClick={() => submit.mutate({ config: changed })}>
                      {submit.isPending ? <Loader2 className="animate-spin" /> : <Send />} {instant ? "সেভ করে চালু করুন" : "অনুমোদনের জন্য পাঠান"}
                    </Button>
                    <Button variant="outline" disabled={!hasChanges} onClick={() => setForm(config.data!.config)}><RotateCcw /> বদল বাতিল</Button>
                    {game !== "default" && config.data.source === "game" && (
                      <Button variant="outline" disabled={!reasonOk || submit.isPending} onClick={() => submit.mutate({ reset_to_default: true })}>ডিফল্ট সেটিংয়ে ফেরান</Button>
                    )}
                  </div>
                  {!reasonOk && hasChanges && <p className="text-xs text-slate-500">পাঠাতে কমপক্ষে ৩ অক্ষরের একটি কারণ লিখুন।</p>}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">অপেক্ষমাণ অনুরোধ</CardTitle>
          <CardDescription>যে অ্যাডমিন অনুরোধ করেছেন তিনি নিজে অনুমোদন দিতে পারেন না। অনুমোদনের পর অনুরোধকারী “চালু করুন” চাপলে তবেই নতুন সেটিং কার্যকর হয়।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {approvals.isError && <AdminErrorAlert error={approvals.error} onRetry={() => void approvals.refetch()} compact />}
          {!approvals.isLoading && pending.length === 0 && <p className="text-sm text-slate-500">কোনো অপেক্ষমাণ অনুরোধ নেই।</p>}
          {pending.map((approval) => {
            const payload = approval.payload as { game_code?: HouseProfitGameCode; previous?: Record<string, unknown>; config?: Record<string, unknown> | null; reset_to_default?: boolean; reason?: string };
            const mine = approval.requested_by_admin_id === myId;
            const changes = describeChanges(payload.previous, payload.reset_to_default ? { reset_to_default: true } : payload.config);
            return (
              <div key={approval.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={approval.status === "approved" ? "success" : "warning"}>{approval.status === "approved" ? "অনুমোদিত — চালু করার অপেক্ষায়" : "অনুমোদনের অপেক্ষায়"}</Badge>
                  <span className="text-sm font-semibold">{GAME_NAMES_BN[payload.game_code ?? "default"]}</span>
                  <span className="text-xs text-slate-500">মেয়াদ: {formatDateTimeBn(approval.expires_at)}</span>
                  {mine && <Badge variant="outline">আপনার অনুরোধ</Badge>}
                </div>
                {payload.reason && <p className="text-sm text-slate-700">কারণ: {payload.reason}</p>}
                <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">{changes.length ? changes.map((line) => <li key={line}>{line}</li>) : <li>কোনো মান বদলায়নি</li>}</ul>
                <div className="flex flex-wrap gap-2">
                  {approval.status === "pending" && !mine && (
                    <>
                      <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ approval, decision: "approve" })}><CheckCircle2 /> অনুমোদন দিন</Button>
                      <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ approval, decision: "reject" })}><XCircle /> বাতিল করুন</Button>
                    </>
                  )}
                  {approval.status === "pending" && mine && <p className="text-xs text-slate-500">অন্য একজন অ্যাডমিনের অনুমোদনের অপেক্ষায়।</p>}
                  {approval.status === "approved" && mine && <Button size="sm" disabled={apply.isPending} onClick={() => apply.mutate(approval.id)}>{apply.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} চালু করুন</Button>}
                  {approval.status === "approved" && !mine && <p className="text-xs text-slate-500">অনুরোধকারী অ্যাডমিন “চালু করুন” চাপলে কার্যকর হবে।</p>}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><History className="size-5" /> পরিবর্তনের ইতিহাস — {GAME_NAMES_BN[game]}</CardTitle>
          <CardDescription>কে কখন কী বদলেছেন। কোনো পরিবর্তনের আগের অবস্থায় ফিরতে “আগের সেটিংয়ে ফেরান” চাপুন{instant ? "" : " (এটিও অনুমোদন লাগবে)"}।</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.isError && <AdminErrorAlert error={history.error} onRetry={() => void history.refetch()} compact />}
          {!history.isLoading && (history.data ?? []).length === 0 && <p className="text-sm text-slate-500">এখনো কোনো পরিবর্তন হয়নি।</p>}
          {(history.data ?? []).map((entry) => {
            const applied = entry.action === "house_profit.config.updated";
            return (
              <div key={entry.id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge variant={applied ? "success" : "secondary"}>{applied ? "চালু হয়েছে" : "অনুরোধ করা হয়েছে"}</Badge>
                    <span className="font-medium">{entry.admin_user?.display_name || entry.admin_user?.email || "অজানা অ্যাডমিন"}</span>
                    <span className="text-xs text-slate-500">{formatDateTimeBn(entry.created_at)}</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-slate-600">{describeChanges(entry.old_values, entry.new_values).map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
                {applied && canManage && (
                  <Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(entry.id)}><RotateCcw /> আগের সেটিংয়ে ফেরান</Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
