"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  KeyRound,
  Loader2,
  Pencil,
  Play,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { hasAdminPermission } from "@/lib/admin-permissions";
import type { PlatformAppRecord } from "@/types/admin";
import { AdminErrorAlert, ConfirmDialog } from "@/components/admin/admin-ui";
import { EmptyState, PageHeader, ResponsiveTable, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { formatCount } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import { IntegrationGuideModal } from "./integration-guide-modal";
import { WalletDiagnosticsModal } from "./wallet-diagnostics-modal";

type FormState = {
  app_name: string;
  app_key: string;
  package_name: string;
  sha_key: string;
  wallet_mode: "local" | "seamless";
  wallet_base_url: string;
  player_token_secret: string;
  allowed_origins: string;
  status: "active" | "disabled";
};

const emptyForm = (): FormState => ({
  app_name: "",
  app_key: "",
  package_name: "",
  sha_key: "",
  wallet_mode: "local",
  wallet_base_url: "",
  player_token_secret: "",
  allowed_origins: "*",
  status: "active",
});

function formFromApp(app: PlatformAppRecord): FormState {
  return {
    app_name: app.app_name,
    app_key: app.app_key || "",
    package_name: app.package_name,
    sha_key: app.sha_key,
    wallet_mode: app.wallet_mode || "local",
    wallet_base_url: app.wallet_base_url || "",
    player_token_secret: app.player_token_secret || "",
    allowed_origins: app.allowed_origins || "*",
    status: app.status,
  };
}

export function PlatformAppsAdminPanel() {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const canManage = hasAdminPermission(identity.role, "platform.app.manage");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformAppRecord | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [deleteTarget, setDeleteTarget] = useState<PlatformAppRecord | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<{ app_name: string; signing_secret: string } | null>(null);

  const [guideApp, setGuideApp] = useState<PlatformAppRecord | null>(null);
  const [diagnosticsApp, setDiagnosticsApp] = useState<PlatformAppRecord | null>(null);
  const [launchApp, setLaunchApp] = useState<PlatformAppRecord | null>(null);
  const [launchForm, setLaunchForm] = useState({ userId: "", username: "", game: "monk-wheel" });

  const apps = useQuery({
    queryKey: ["admin", "platform-apps"],
    queryFn: () => adminClient.platformApps(),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "platform-apps"] });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        return adminClient.updatePlatformApp(editing.id, {
          app_name: form.app_name.trim(),
          app_key: form.app_key.trim() || null,
          sha_key: form.sha_key.trim(),
          wallet_mode: form.wallet_mode,
          wallet_base_url: form.wallet_base_url.trim() || null,
          player_token_secret: form.player_token_secret.trim() || null,
          allowed_origins: form.allowed_origins.trim() || null,
          status: form.status,
        });
      }
      return adminClient.createPlatformApp({
        app_name: form.app_name.trim(),
        app_key: form.app_key.trim() || null,
        package_name: form.package_name.trim().toLowerCase(),
        sha_key: form.sha_key.trim(),
        wallet_mode: form.wallet_mode,
        wallet_base_url: form.wallet_base_url.trim() || null,
        player_token_secret: form.player_token_secret.trim() || null,
        allowed_origins: form.allowed_origins.trim() || null,
        status: form.status,
      });
    },
    onSuccess: async (result) => {
      toast.success(editing ? "অ্যাপ আপডেট হয়েছে" : "অ্যাপ তৈরি হয়েছে");
      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm());
      if (result?.signing_secret) {
        setRevealedSecret({
          app_name: result.app_name,
          signing_secret: result.signing_secret,
        });
      }
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const remove = useMutation({
    mutationFn: (app: PlatformAppRecord) => adminClient.deletePlatformApp(app.id),
    onSuccess: async () => {
      toast.success("অ্যাপ মুছে ফেলা হয়েছে");
      setDeleteTarget(null);
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const rotateSecret = useMutation({
    mutationFn: (app: PlatformAppRecord) => adminClient.regeneratePlatformAppSigningSecret(app.id),
    onSuccess: async (result) => {
      toast.success("সাইনিং সিক্রেট বদলানো হয়েছে");
      if (result?.signing_secret) {
        setRevealedSecret({
          app_name: result.app_name,
          signing_secret: result.signing_secret,
        });
      }
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  // Launch a game exactly as the host app would: a signed player token whose
  // `sub` is the host app's own user id (e.g. "3"). With a seamless wallet the
  // game then shows that user's real host balance.
  const launchTestGame = useMutation({
    mutationFn: async ({ app, tab }: { app: PlatformAppRecord; tab: Window | null }) => {
      const res = await adminClient.generatePlatformAppLaunchUrl(app.id, {
        game: launchForm.game,
        user_id: launchForm.userId.trim(),
        username: launchForm.username.trim() || undefined,
      });
      if (tab) tab.location.href = res.launch_url;
      else window.open(res.launch_url, "_blank");
    },
    onSuccess: () => {
      toast.success(`ইউজার ${launchForm.userId.trim()} হিসেবে গেম খোলা হয়েছে`);
      setLaunchApp(null);
    },
    onError: (err: unknown, { tab }) => {
      tab?.close();
      notifyAdminError(err);
    },
  });

  function submitLaunch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!launchApp || !launchForm.userId.trim()) return;
    // Open the tab inside the click so popup blockers allow it.
    const tab = window.open("about:blank", "_blank");
    launchTestGame.mutate({ app: launchApp, tab });
  }

  const activeCount = useMemo(
    () => (apps.data || []).filter((app) => app.status === "active").length,
    [apps.data],
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setDialogOpen(true);
  }

  function openEdit(app: PlatformAppRecord) {
    setEditing(app);
    setForm(formFromApp(app));
    setDialogOpen(true);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="প্ল্যাটফর্ম অ্যাপ"
        description="যে হোস্ট অ্যাপগুলোর ভেতরে গেম খেলা হয়: তাদের যুক্ত করুন, কয়েন কোথায় থাকবে ঠিক করুন আর সংযোগ টেস্ট করুন।"
        actions={
          <>
            <Link href="/admin/integration" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4">
              <BookOpen className="size-4" /> ইন্টিগ্রেশন গাইড
            </Link>
            {canManage && (
              <button type="button" onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 font-medium text-white">
                <Plus className="size-4" /> নতুন অ্যাপ
              </button>
            )}
          </>
        }
      />

      {!canManage && <p className="rounded-xl bg-paper p-3 text-sm">শুধু সুপার অ্যাডমিন অ্যাপ যোগ, বদল বা মুছতে পারেন। আপনি টেস্ট আর গেম খুলে দেখতে পারবেন।</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="যুক্ত অ্যাপ" value={apps.data ? formatCount(apps.data.length) : "…"} />
        <StatCard label="সক্রিয় অ্যাপ" value={apps.isLoading ? "…" : formatCount(activeCount)} hint="এগুলোর প্লেয়াররা এখন খেলতে পারছে" />
      </div>

      <Section
        title="যুক্ত অ্যাপসমূহ"
        description={<>“লোকাল ওয়ালেট” মানে কয়েন এই গেম প্ল্যাটফর্মে থাকে। “সিমলেস” মানে কয়েন হোস্ট অ্যাপে থাকে, প্রতিটি বেটে সেখান থেকে কাটা ও যোগ হয়।</>}
      >
        {apps.isError && <AdminErrorAlert error={apps.error} onRetry={() => void apps.refetch()} compact />}
        {apps.isLoading ? (
          <SkeletonBlock className="h-40 w-full" />
        ) : (
          <ResponsiveTable
            rows={apps.data ?? []}
            rowKey={(app) => app.id}
            empty={
              <EmptyState
                title="এখনো কোনো অ্যাপ যুক্ত হয়নি"
                description="প্রথম হোস্ট অ্যাপ যুক্ত করুন; তার জন্য একটি গোপন সাইনিং সিক্রেট তৈরি হবে।"
                action={canManage ? <button type="button" onClick={openCreate} className="h-10 rounded-xl bg-navy px-4 font-medium text-white">নতুন অ্যাপ</button> : undefined}
              />
            }
            columns={[
              {
                key: "name",
                header: "অ্যাপ",
                primary: true,
                cell: (app) => (
                  <span className="block min-w-0">
                    <span className="block truncate font-medium">{app.app_name}</span>
                    <span className="block truncate font-mono text-xs text-muted">{app.package_name}</span>
                  </span>
                ),
              },
              {
                key: "wallet",
                header: "কয়েন কোথায়",
                cell: (app) =>
                  app.wallet_mode === "seamless" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-coin-soft px-2 py-0.5 text-sm text-coin"><Zap className="size-3.5" /> হোস্ট অ্যাপে (সিমলেস)</span>
                  ) : (
                    <span className="rounded-full bg-paper px-2 py-0.5 text-sm">এখানে (লোকাল)</span>
                  ),
              },
              { key: "secret", header: "সাইনিং সিক্রেট", hideOnMobile: true, cell: (app) => <span className="font-mono text-xs">{app.signing_secret_preview}{app.has_rotated_signing_secret ? " · বদলানো হয়েছে" : ""}</span> },
              { key: "status", header: "অবস্থা", cell: (app) => <span className={cn("rounded-full px-2 py-0.5 text-sm", app.status === "active" ? "bg-ledger-soft text-ledger" : "bg-paper text-muted")}>{app.status === "active" ? "সক্রিয়" : "নিষ্ক্রিয়"}</span> },
              {
                key: "tools",
                header: "কাজ",
                align: "right",
                cell: (app) => (
                  <span className="flex flex-wrap justify-end gap-1.5">
                    <button type="button" onClick={() => setGuideApp(app)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm"><BookOpen className="size-3.5" /> কোড</button>
                    {app.wallet_mode === "seamless" && (
                      <button type="button" onClick={() => setDiagnosticsApp(app)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm" title="হোস্ট ওয়ালেটের সাথে সংযোগ পরীক্ষা"><Zap className="size-3.5" /> সংযোগ টেস্ট</button>
                    )}
                    <button type="button" onClick={() => setLaunchApp(app)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm"><Play className="size-3.5" /> গেম খুলুন</button>
                    {canManage && (
                      <>
                        <ConfirmDialog
                          trigger={<button type="button" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm"><KeyRound className="size-3.5" /> সিক্রেট বদলান</button>}
                          title={`${app.app_name}-এর সাইনিং সিক্রেট বদলাবেন?`}
                          description="নতুন সিক্রেট একবারই দেখানো হবে — সেটা হোস্ট অ্যাপের সার্ভারে বসাতে হবে। কিছু সময় পুরোনো সিক্রেটও চলবে, যাতে অ্যাপ বন্ধ না হয়।"
                          confirmLabel="হ্যাঁ, বদলান"
                          onConfirm={() => rotateSecret.mutateAsync(app).then(() => undefined).catch(() => undefined)}
                        />
                        <button type="button" onClick={() => openEdit(app)} aria-label={`${app.app_name} বদলান`} className="grid size-8 place-items-center rounded-lg border border-line"><Pencil className="size-3.5" /></button>
                        <button type="button" onClick={() => setDeleteTarget(app)} aria-label={`${app.app_name} মুছুন`} className="grid size-8 place-items-center rounded-lg border border-line text-loss"><Trash2 className="size-3.5" /></button>
                      </>
                    )}
                  </span>
                ),
              },
            ]}
          />
        )}
      </Section>

      {/* Create / Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditing(null);
            setForm(emptyForm());
          }
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "প্ল্যাটফর্ম অ্যাপ সম্পাদনা" : "নতুন প্ল্যাটফর্ম অ্যাপ"}</DialogTitle>
            <DialogDescription>
              অ্যাপের পরিচয় তথ্য আর ওয়ালেট সিঙ্কের ধরন ঠিক করুন।
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="app_name">অ্যাপের নাম</Label>
                <Input
                  id="app_name"
                  value={form.app_name}
                  onChange={(event) => setForm({ ...form, app_name: event.target.value })}
                  placeholder="যেমন: Zimo Live"
                  minLength={1}
                  maxLength={120}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="app_key">অ্যাপ কী (slug)</Label>
                <Input
                  id="app_key"
                  value={form.app_key}
                  onChange={(event) => setForm({ ...form, app_key: event.target.value })}
                  placeholder="যেমন: zimo-live"
                  maxLength={64}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="package_name">প্যাকেজ নাম (Android)</Label>
              <Input
                id="package_name"
                value={form.package_name}
                onChange={(event) => setForm({ ...form, package_name: event.target.value })}
                placeholder="com.example.zimo"
                minLength={3}
                maxLength={255}
                required
                disabled={Boolean(editing)}
              />
              {editing && (
                <p className="text-xs text-slate-500">
                  তৈরির পর প্যাকেজ নাম বদলানো যায় না।
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="sha_key">SHA-256 ফিঙ্গারপ্রিন্ট</Label>
              <Input
                id="sha_key"
                value={form.sha_key}
                onChange={(event) => setForm({ ...form, sha_key: event.target.value })}
                placeholder="AA:BB:CC:DD:EE:FF:..."
                minLength={8}
                maxLength={128}
                required
              />
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-4 bg-slate-50">
              <div className="space-y-2">
                <Label className="font-bold text-slate-800">ওয়ালেট মোড</Label>
                <Select
                  value={form.wallet_mode}
                  onValueChange={(val: "local" | "seamless") =>
                    setForm({ ...form, wallet_mode: val })
                  }
                >
                  <SelectTrigger className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="local">লোকাল ওয়ালেট (প্ল্যাটফর্মে কয়েন থাকবে)</SelectItem>
                    <SelectItem value="seamless">সিমলেস ওয়ালেট (হোস্ট অ্যাপে কয়েন থাকবে)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500">
                  সিমলেস মোডে প্রতিটি বেটে সরাসরি হোস্ট সার্ভার থেকে কয়েন কাটা ও যোগ হয়।
                </p>
              </div>

              {form.wallet_mode === "seamless" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="wallet_base_url">হোস্ট ওয়ালেটের বেস URL</Label>
                    <Input
                      id="wallet_base_url"
                      value={form.wallet_base_url}
                      onChange={(e) => setForm({ ...form, wallet_base_url: e.target.value })}
                      placeholder="https://api.yourdomain.com"
                      className="bg-white"
                      required={form.wallet_mode === "seamless"}
                    />
                    <p className="text-xs text-slate-500">
                      যে API লাগবে: <code>/internal/wallet/debit</code>, <code>/credit</code>, and <code>/balance</code>.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="player_token_secret">প্লেয়ার টোকেন সিক্রেট (HS256)</Label>
                    <Input
                      id="player_token_secret"
                      value={form.player_token_secret}
                      onChange={(e) => setForm({ ...form, player_token_secret: e.target.value })}
                      placeholder="প্লেয়ার টোকেন সাইন করার গোপন কী"
                      className="bg-white"
                      minLength={8}
                    />
                    <p className="text-xs text-slate-500">
                      খালি রাখলে সাইনিং সিক্রেটই ব্যবহার হবে।
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="allowed_origins">অনুমোদিত iframe ডোমেইন</Label>
                    <Input
                      id="allowed_origins"
                      value={form.allowed_origins}
                      onChange={(e) => setForm({ ...form, allowed_origins: e.target.value })}
                      placeholder="https://yourdomain.com, *"
                      className="bg-white"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <Label>অবস্থা</Label>
              <Select
                value={form.status}
                onValueChange={(value: "active" | "disabled") =>
                  setForm({ ...form, status: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">সক্রিয়</SelectItem>
                  <SelectItem value="disabled">নিষ্ক্রিয়</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                বাতিল
              </Button>
              <Button type="submit" disabled={!canManage || save.isPending} className="bg-indigo-600 hover:bg-indigo-700">
                {save.isPending ? <Loader2 className="animate-spin" /> : null}
                {editing ? "পরিবর্তন সেভ করুন" : "অ্যাপ তৈরি করুন"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>অ্যাপ মুছে ফেলুন</DialogTitle>
            <DialogDescription>
              মুছুন <strong>{deleteTarget?.app_name}</strong> ({deleteTarget?.package_name})?
              Mobile clients using this registration will no longer be trusted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              বাতিল
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => deleteTarget && remove.mutate(deleteTarget)}
            >
              {remove.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
              Delete app
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revealed Secret Dialog */}
      <Dialog open={Boolean(revealedSecret)} onOpenChange={(open) => !open && setRevealedSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>সাইনিং সিক্রেট সংরক্ষণ করুন</DialogTitle>
            <DialogDescription>
              এখনই এই সিক্রেটটি <strong>{revealedSecret?.app_name}</strong>-এর ব্যাকএন্ডে সংরক্ষণ করুন।
              এটি আর দেখানো হবে না।
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-slate-950 p-4 font-mono text-xs break-all text-emerald-300">
            {revealedSecret?.signing_secret}
          </div>
          <DialogFooter>
            <Button
              onClick={async () => {
                if (revealedSecret?.signing_secret) {
                  await navigator.clipboard.writeText(revealedSecret.signing_secret);
                  toast.success("সাইনিং সিক্রেট কপি হয়েছে");
                }
              }}
            >
              সিক্রেট কপি করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Launch As User Dialog */}
      <Dialog open={Boolean(launchApp)} onOpenChange={(open) => !open && setLaunchApp(null)}>
        <DialogContent>
          <form onSubmit={submitLaunch}>
            <DialogHeader>
              <DialogTitle>ইউজার হিসেবে গেম খুলুন</DialogTitle>
              <DialogDescription>
                <strong>{launchApp?.app_name}</strong>-এর মতো করেই সাইন করা টোকেন দিয়ে গেম খোলে।
                হোস্ট অ্যাপের ইউজার আইডি দিন (যেমন <code>3</code>)। সিমলেস মোডে এটি ইউজারের আসল
                ব্যালান্স দেখাবে এবং বেট করলে আসল কয়েন কাটা হবে — সাবধানে ব্যবহার করুন।
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="launch-user-id">হোস্ট অ্যাপের ইউজার আইডি</Label>
                <Input
                  id="launch-user-id"
                  required
                  autoFocus
                  maxLength={128}
                  placeholder="e.g. 3"
                  value={launchForm.userId}
                  onChange={(event) =>
                    setLaunchForm((current) => ({ ...current, userId: event.target.value }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="launch-username">নাম (ঐচ্ছিক)</Label>
                <Input
                  id="launch-username"
                  maxLength={64}
                  placeholder="টেস্ট প্লেয়ার"
                  value={launchForm.username}
                  onChange={(event) =>
                    setLaunchForm((current) => ({ ...current, username: event.target.value }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label>গেম</Label>
                <Select
                  value={launchForm.game}
                  onValueChange={(game) => setLaunchForm((current) => ({ ...current, game }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monk-wheel">Monk Wheel</SelectItem>
                    <SelectItem value="greedy">Greedy</SelectItem>
                    <SelectItem value="lucky-77">Lucky 77</SelectItem>
                    <SelectItem value="teen-patti">তিন পাত্তি</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setLaunchApp(null)}>
                বাতিল
              </Button>
              <Button type="submit" disabled={launchTestGame.isPending || !launchForm.userId.trim()}>
                {launchTestGame.isPending ? <Loader2 className="animate-spin" /> : <Play />}
                Launch game
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Integration Guide Modal */}
      <IntegrationGuideModal
        app={guideApp}
        open={Boolean(guideApp)}
        onOpenChange={(open) => !open && setGuideApp(null)}
      />

      {/* Wallet Diagnostics Modal */}
      <WalletDiagnosticsModal
        app={diagnosticsApp}
        open={Boolean(diagnosticsApp)}
        onOpenChange={(open) => !open && setDiagnosticsApp(null)}
      />
    </div>
  );
}
