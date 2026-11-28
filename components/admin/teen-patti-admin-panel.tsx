"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Pause,
  Play,
  // Plus,
  RefreshCw,
  Rocket,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { TeenPattiConfigEditor } from "@/components/admin/teen-patti-config-editor";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { canManageGames } from "@/lib/admin-permissions";
import type {
  AdminApproval,
  CreateTeenPattiAdminConfigInput,
  TeenPattiAdminConfigVersion,
} from "@/types/admin";

type EditorState =
  | { mode: "create"; initial: CreateTeenPattiAdminConfigInput }
  | { mode: "edit"; config: TeenPattiAdminConfigVersion };

function configInput(
  config: TeenPattiAdminConfigVersion,
): CreateTeenPattiAdminConfigInput {
  return {
    betting_duration_ms: config.betting_duration_ms,
    lock_duration_ms: config.lock_duration_ms,
    drawing_duration_ms: config.drawing_duration_ms,
    result_duration_ms: config.result_duration_ms,
    min_bet: config.min_bet,
    max_single_bet: config.max_single_bet,
    max_round_bet: config.max_round_bet,
    rake_bps: config.rake_bps,
    winner_payout_bps: config.winner_payout_bps ?? 20000,
    notes: config.notes || "",
    options: config.options.map(
      ({ code, name, image_url, asset_id, display_order, is_enabled }) => ({
        code,
        name,
        image_url,
        asset_id,
        display_order,
        is_enabled,
      }),
    ),
    chip_values: config.chip_values.map(
      ({ amount, display_order, is_enabled }) => ({
        amount,
        display_order,
        is_enabled,
      }),
    ),
  };
}

function statusVariant(
  status: string,
): "success" | "warning" | "secondary" | "outline" {
  if (status === "published" || status === "running") return "success";
  if (status === "draft" || status === "paused" || status === "review_pending")
    return "warning";
  return "secondary";
}

function formatRakePercent(rakeBps: number) {
  return `${(rakeBps / 100).toFixed(2)}%`;
}

function openEditorForConfig(config: TeenPattiAdminConfigVersion): EditorState {
  return { mode: "edit", config };
}

function saveLabel(config?: TeenPattiAdminConfigVersion) {
  if (!config) return "ড্রাফট তৈরি করুন";
  return config.status === "published" ? "পরিবর্তন সেভ করুন" : "ড্রাফট সেভ করুন";
}

export function TeenPattiAdminPanel() {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [publishTarget, setPublishTarget] =
    useState<TeenPattiAdminConfigVersion | null>(null);

  const runtime = useQuery({
    queryKey: ["admin", "teen-patti", "runtime"],
    queryFn: adminClient.teenPatti.runtime,
    refetchInterval: 5000,
  });
  const configs = useQuery({
    queryKey: ["admin", "teen-patti", "configs"],
    queryFn: adminClient.teenPatti.configs,
  });
  const approvals = useQuery({
    queryKey: ["admin", "approvals", "teen-patti"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 8000,
  });

  const canManage = canManageGames(identity.role);

  const teenPattiApprovals = useMemo(
    () =>
      (approvals.data?.data || []).filter(
        (item) => item.action_type === "teen_patti.config.publish",
      ),
    [approvals.data],
  );

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "teen-patti"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "approvals"] }),
    ]);
  }

  const action = useMutation({
    mutationFn: async (next: "resume" | "pause") =>
      next === "resume"
        ? adminClient.teenPatti.resume()
        : adminClient.teenPatti.pause(),
    onSuccess: async (_data, next) => {
      toast.success(
        next === "resume" ? "তিন পাত্তি আবার চালু হয়েছে" : "তিন পাত্তি নিরাপদে বিরতিতে গেছে",
      );
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const publish = useMutation({
    mutationFn: (id: string) => adminClient.teenPatti.publish(id),
    onSuccess: async (data) => {
      const result = data as { approval_id?: string };
      toast.success(
        result?.approval_id
          ? "পাবলিশের অনুরোধ অনুমোদনের জন্য পাঠানো হয়েছে"
          : "কনফিগ পাবলিশ হয়েছে",
      );
      setPublishTarget(null);
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const decide = useMutation({
    mutationFn: ({
      approval,
      decision,
    }: {
      approval: AdminApproval;
      decision: "approve" | "reject";
    }) =>
      decision === "approve"
        ? adminClient.approve(approval.id, "তিন পাত্তি পরিচালনা থেকে অনুমোদিত")
        : adminClient.reject(approval.id, "তিন পাত্তি পরিচালনা থেকে বাতিল"),
    onSuccess: async (_data, variables) => {
      toast.success(`${variables.decision === "approve" ? "অনুমোদন দেওয়া হয়েছে" : "অনুরোধ বাতিল হয়েছে"}`);
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const applyApproved = useMutation({
    mutationFn: adminClient.teenPatti.publishApproved,
    onSuccess: async () => {
      toast.success("অনুমোদিত তিন পাত্তি কনফিগ এখন চালু");
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  async function save(payload: CreateTeenPattiAdminConfigInput) {
    if (!editor) return;
    if (editor.mode === "create")
      await adminClient.teenPatti.createConfig(payload);
    else await adminClient.teenPatti.updateConfig(editor.config.id, payload);
    toast.success(
      editor.mode === "create"
        ? "কনফিগ ড্রাফট তৈরি হয়েছে"
        : editor.config.status === "published"
          ? "কনফিগ আপডেট হয়েছে"
          : "কনফিগ ড্রাফট আপডেট হয়েছে",
    );
    setEditor(null);
    await refresh();
  }

  const editingConfig = editor?.mode === "edit" ? editor.config : undefined;
  const editorKey = editor
    ? editor.mode === "create"
      ? "create"
      : editor.config.id
    : "closed";
  const editorTitle =
    editor?.mode === "create"
      ? "নতুন তিন পাত্তি কনফিগ"
      : `ভার্সন ${editingConfig?.version} সম্পাদনা`;
  const editorDescription =
    editor?.mode === "create"
      ? "সময়, বেটের সীমা, রেক, ডেক আর চিপ ঠিক করুন। ড্রাফট সেভ করে তারপর অনুমোদনের জন্য পাঠান।"
      : editingConfig?.status === "published"
        ? "সময়, বেটের সীমা, রেক, ডেক আর চিপ বদলান। সেভ করলেই এই চালু ভার্সনে সাথে সাথে কার্যকর হবে।"
        : "সময়, বেটের সীমা, রেক, ডেক আর চিপ বদলান। ড্রাফট সেভ করে তারপর অনুমোদনের জন্য পাঠান।";

  if (runtime.isLoading || configs.isLoading)
    return (
      <div className="grid min-h-64 place-items-center">
        <Loader2 className="size-6 animate-spin text-slate-400" />
      </div>
    );

  if (runtime.isError || configs.isError)
    return (
      <Alert variant="destructive">
        <AlertTitle>তিন পাত্তি পরিচালনা এখন পাওয়া যাচ্ছে না</AlertTitle>
        <AlertDescription>
          {(runtime.error || configs.error)?.message || "সার্ভারে সংযোগ পাওয়া যায়নি।"}
        </AlertDescription>
      </Alert>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            গেম পরিচালনা
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            তিন পাত্তি পরিচালনা
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            গেম চালু/বিরতি করুন আর নতুন সেটিং পাবলিশ করুন। পাবলিশ হলে প্লেয়াররা স্বয়ংক্রিয়ভাবে নতুন সেটিং পায়।
          </p>
        </div>
        <Button variant="outline" onClick={() => void refresh()}>
          <RefreshCw /> রিফ্রেশ
        </Button>
      </div>

      {!canManage && (
        <Alert variant="warning">
          <ShieldCheck />
          <AlertTitle>শুধু দেখার অনুমতি</AlertTitle>
          <AlertDescription>
            আপনার ভূমিকায় তিন পাত্তির সেটিং দেখা যাবে, কিন্তু বদলানো যাবে না।
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>গেমের অবস্থা</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl capitalize">
              <Badge variant={statusVariant(runtime.data?.status || "unknown")}>
                {runtime.data?.status || "unknown"}
              </Badge>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>চালু কনফিগ</CardDescription>
            <CardTitle className="text-2xl">
              {runtime.data?.active_config_version?.version
                ? `ভার্সন ${runtime.data.active_config_version.version}`
                : "পাবলিশ হয়নি"}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>চলতি রাউন্ড</CardDescription>
            <CardTitle className="truncate text-base">
              {runtime.data?.current_round?.status?.replaceAll("_", " ") ||
                "কোনো রাউন্ড চলছে না"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>চালু / বিরতি</CardTitle>
            <CardDescription>
              বিরতি দিলে চলতি রাউন্ড নিরাপদে শেষ হয়, নতুন রাউন্ড শুরু হয় না। চালু করলে আবার রাউন্ড শুরু হয়।
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={
                !canManage ||
                action.isPending ||
                runtime.data?.status !== "running"
              }
              onClick={() => action.mutate("pause")}
            >
              <Pause /> বিরতি দিন
            </Button>
            <Button
              disabled={
                !canManage ||
                action.isPending ||
                runtime.data?.status === "running"
              }
              onClick={() => action.mutate("resume")}
            >
              <Play /> চালু করুন
            </Button>
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>কনফিগ ভার্সনসমূহ</CardTitle>
            <CardDescription>
              তিন পাত্তির কনফিগ তৈরি, সম্পাদনা, কপি আর পাবলিশ করুন।
            </CardDescription>
          </div>
          {/* <Button
            disabled={!canManage}
            onClick={() =>
              setEditor({ mode: "create", initial: newTeenPattiConfigDefaults })
            }
          >
            <Plus /> নতুন কনফিগ
          </Button> */}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ভার্সন</TableHead>
                <TableHead>অবস্থা</TableHead>
                <TableHead>সময়</TableHead>
                <TableHead>বেটের সীমা</TableHead>
                <TableHead>রেক</TableHead>
                <TableHead>ডেক / চিপ</TableHead>
                <TableHead className="text-right">কাজ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(configs.data || []).map((config) => (
                <TableRow key={config.id}>
                  <TableCell className="font-semibold">
                    v{config.version}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={statusVariant(config.status)}
                      className="capitalize"
                    >
                      {config.status.replaceAll("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-slate-500"
                      onClick={() => setEditor(openEditorForConfig(config))}
                    >
                      {config.betting_duration_ms / 1000}s bet ·{" "}
                      {config.drawing_duration_ms / 1000}s draw
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-slate-500"
                      onClick={() => setEditor(openEditorForConfig(config))}
                    >
                      {config.min_bet} – {config.max_round_bet}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-slate-500"
                      onClick={() => setEditor(openEditorForConfig(config))}
                    >
                      {formatRakePercent(config.rake_bps)}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-slate-500"
                      onClick={() => setEditor(openEditorForConfig(config))}
                    >
                      {config.options.filter((item) => item.is_enabled).length}{" "}
                      /{" "}
                      {
                        config.chip_values.filter((item) => item.is_enabled)
                          .length
                      }
                    </Button>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditor(openEditorForConfig(config))}
                      >
                        <Settings2 /> সম্পাদনা
                      </Button>
                      {config.status === "draft" && (
                        <Button
                          size="sm"
                          disabled={!canManage || publish.isPending}
                          onClick={() => setPublishTarget(config)}
                        >
                          <Rocket /> পাবলিশ
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>তিন পাত্তি পাবলিশ অনুমোদন</CardTitle>
          <CardDescription>
            পাবলিশ করতে আরেকজন যোগ্য অ্যাডমিনের অনুমোদন লাগে (সুপার অ্যাডমিনের লাগে না)। অনুমোদনের পর অনুরোধকারী এখান থেকে চালু করতে পারেন।
          </CardDescription>
        </CardHeader>
        <CardContent>
          {teenPattiApprovals.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>অনুরোধ</TableHead>
                  <TableHead>অবস্থা</TableHead>
                  <TableHead>মেয়াদ</TableHead>
                  <TableHead className="text-right">কাজ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teenPattiApprovals.map((approval) => {
                  const requestedByMe =
                    approval.requested_by_admin_id === identity.id;
                  return (
                    <TableRow key={approval.id}>
                      <TableCell className="font-mono text-xs">
                        {approval.id}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            approval.status === "approved"
                              ? "success"
                              : approval.status === "pending"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {approval.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-slate-500">
                        {new Date(approval.expires_at).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {approval.status === "pending" && !requestedByMe && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={decide.isPending}
                                onClick={() =>
                                  decide.mutate({
                                    approval,
                                    decision: "reject",
                                  })
                                }
                              >
                                বাতিল
                              </Button>
                              <Button
                                size="sm"
                                disabled={decide.isPending}
                                onClick={() =>
                                  decide.mutate({
                                    approval,
                                    decision: "approve",
                                  })
                                }
                              >
                                অনুমোদন
                              </Button>
                            </>
                          )}
                          {approval.status === "approved" && requestedByMe && (
                            <Button
                              size="sm"
                              disabled={applyApproved.isPending}
                              onClick={() => applyApproved.mutate(approval.id)}
                            >
                              <Rocket /> চালু করুন
                            </Button>
                          )}
                          {approval.status === "pending" && requestedByMe && (
                            <span className="text-xs text-slate-500">
                              আরেকজন অ্যাডমিনের অপেক্ষায়
                            </span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">
              কোনো তিন পাত্তি পাবলিশ অনুরোধ নেই।
            </p>
          )}
        </CardContent>
      </Card>

      <Sheet
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-4xl"
        >
          <SheetHeader>
            <SheetTitle>{editorTitle}</SheetTitle>
            <SheetDescription>{editorDescription}</SheetDescription>
          </SheetHeader>
          {editor && (
            <div className="space-y-4 px-4 pb-6">
              <TeenPattiConfigEditor
                key={editorKey}
                initial={
                  editor.mode === "create"
                    ? editor.initial
                    : configInput(editor.config)
                }
                submitLabel={saveLabel(editingConfig)}
                readOnly={!canManage}
                onSave={save}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(publishTarget)}
        onOpenChange={(open) => {
          if (!open) setPublishTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Publish configuration v{publishTarget?.version}
            </DialogTitle>
            <DialogDescription>
              পুরো ড্রাফটটি অনুমোদনের জন্য পাঠানো হবে (সুপার অ্যাডমিন হলে অনুমোদন ছাড়াই সাথে সাথে পাবলিশ হবে)। অনুমোদিত হয়ে চালু হলে প্লেয়ারদের তিন পাত্তিতে নতুন সেটিং দেখাবে।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishTarget(null)}>
              বাতিল
            </Button>
            <Button
              disabled={publish.isPending}
              onClick={() => publishTarget && publish.mutate(publishTarget.id)}
            >
              {publish.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Rocket />
              )}{" "}
              Submit for approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
