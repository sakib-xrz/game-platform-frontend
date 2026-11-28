"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Plus, Shield } from "lucide-react";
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
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { EmptyState, PageHeader, ResponsiveTable, Section, SkeletonBlock, StatCard } from "@/components/admin/ui";
import { formatCount, formatRelative } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { hasAdminPermission, roleLabel } from "@/lib/admin-permissions";
import type { AdminRole, AdminUserRecord } from "@/types/admin";

type CreateFormState = {
  email: string;
  display_name: string;
  platform_app_id: string;
  password: string;
};

const emptyCreateForm = (): CreateFormState => ({
  email: "",
  display_name: "",
  platform_app_id: "",
  password: "",
});

function canManageRecord(actorRole: AdminRole, record: AdminUserRecord): boolean {
  if (actorRole === "dev_super_admin") return true;
  if (actorRole === "super_admin") return record.role === "game_operator";
  return false;
}

export function AdminUsersPanel() {
  const identity = useAdminIdentity();
  const queryClient = useQueryClient();
  const canManage = hasAdminPermission(identity.role, "admin.manage");
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(() => emptyCreateForm());
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  const admins = useQuery({
    queryKey: ["admin", "admin-users"],
    queryFn: () => adminClient.adminUsers(),
    enabled: canManage,
  });

  const platformApps = useQuery({
    queryKey: ["admin", "platform-apps"],
    queryFn: () => adminClient.platformApps(),
    enabled: canManage,
  });

  const visibleAdmins = useMemo(
    () => (admins.data || []).filter((record) => canManageRecord(identity.role, record)),
    [admins.data, identity.role],
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "admin-users"] });
  };

  const create = useMutation({
    mutationFn: () => {
      if (!createForm.email.trim()) {
        throw new Error("ইমেইল দিতে হবে");
      }
      if (!createForm.display_name.trim()) {
        throw new Error("নাম দিতে হবে");
      }
      if (!createForm.platform_app_id.trim()) {
        throw new Error("একটি প্ল্যাটফর্ম অ্যাপ বেছে নিতে হবে");
      }
      if (!createForm.password) {
        throw new Error("অস্থায়ী পাসওয়ার্ড দিতে হবে");
      }
      return adminClient.createAdminUser({
        email: createForm.email.trim(),
        display_name: createForm.display_name.trim(),
        platform_app_id: createForm.platform_app_id.trim(),
        password: createForm.password,
        force_password_change: true,
      });
    },
    onSuccess: async () => {
      toast.success("অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে");
      setCreateOpen(false);
      setCreateForm(emptyCreateForm());
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const updateStatus = useMutation({
    mutationFn: ({ record, status }: { record: AdminUserRecord; status: AdminUserRecord["status"] }) =>
      adminClient.updateAdminUser(record.id, { status }),
    onSuccess: async () => {
      toast.success("অ্যাডমিন অ্যাকাউন্ট আপডেট হয়েছে");
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const reset = useMutation({
    mutationFn: () => adminClient.resetAdminUserPassword(resetTarget!.id, resetPassword),
    onSuccess: async () => {
      toast.success("পাসওয়ার্ড রিসেট হয়েছে, সব সেশন বন্ধ করা হয়েছে");
      setResetTarget(null);
      setResetPassword("");
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  const revokeSessions = useMutation({
    mutationFn: (record: AdminUserRecord) => adminClient.revokeAdminUserSessions(record.id),
    onSuccess: async () => {
      toast.success("অ্যাডমিনের সব সেশন বন্ধ করা হয়েছে");
      await refresh();
    },
    onError: (reason) =>
      notifyAdminError(reason),
  });

  function openCreate() {
    setCreateForm(emptyCreateForm());
    setCreateOpen(true);
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create.mutate();
  }

  function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reset.mutate();
  }

  if (!canManage) {
    return <EmptyState title="এই পেজ আপনার জন্য নয়" description="অ্যাডমিন অ্যাকাউন্ট পরিচালনা করতে পারেন শুধু সুপার অ্যাডমিন।" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="অ্যাডমিন ব্যবস্থাপনা"
        description="কারা অ্যাডমিন প্যানেলে ঢুকতে পারবে, তাদের অ্যাকাউন্ট তৈরি, বন্ধ বা পাসওয়ার্ড রিসেট করুন।"
        actions={
          <button type="button" onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 font-medium text-white">
            <Plus className="size-4" /> নতুন অ্যাডমিন
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="মোট অ্যাকাউন্ট" value={formatCount(visibleAdmins.length)} hint="আপনি যাদের পরিচালনা করতে পারেন" />
        <StatCard label="সক্রিয়" value={formatCount(visibleAdmins.filter((item) => item.status === "active").length)} hint="এখন লগইন করতে পারেন" />
        <StatCard label="প্ল্যাটফর্ম অ্যাপ" value={formatCount((platformApps.data || []).length)} hint="যে অ্যাপগুলোতে অ্যাডমিন যুক্ত করা যায়" />
      </div>

      <Section title="অ্যাডমিন অ্যাকাউন্ট" description="নিজের অ্যাকাউন্ট এখান থেকে বন্ধ করা যায় না।">
        {admins.isError && <AdminErrorAlert error={admins.error} onRetry={() => void admins.refetch()} compact />}
        {admins.isLoading ? (
          <SkeletonBlock className="h-40 w-full" />
        ) : (
          <ResponsiveTable
            rows={visibleAdmins}
            rowKey={(record) => record.id}
            empty={<EmptyState title="কোনো অ্যাডমিন নেই" description="“নতুন অ্যাডমিন” চেপে প্রথম অ্যাকাউন্ট তৈরি করুন।" />}
            columns={[
              {
                key: "admin",
                header: "অ্যাডমিন",
                primary: true,
                cell: (record) => (
                  <span className="block min-w-0">
                    <span className="block truncate font-medium">{record.display_name}{record.id === identity.id && <span className="ml-1 text-sm font-normal text-muted">(আপনি)</span>}</span>
                    <span className="block truncate text-xs text-muted">{record.email}</span>
                  </span>
                ),
              },
              { key: "role", header: "ভূমিকা", cell: (record) => roleLabel(record.role) },
              { key: "app", header: "অ্যাপ", cell: (record) => record.platform_app?.app_name ?? "—" },
              {
                key: "status",
                header: "অবস্থা",
                cell: (record) => (
                  <span className={cn("rounded-full px-2 py-0.5 text-sm", record.status === "active" ? "bg-ledger-soft text-ledger" : record.status === "locked" ? "bg-coin-soft text-coin" : "bg-paper text-muted")}>
                    {record.status === "active" ? "সক্রিয়" : record.status === "locked" ? "লক" : "নিষ্ক্রিয়"}
                  </span>
                ),
              },
              { key: "last", header: "শেষ লগইন", hideOnMobile: true, cell: (record) => <span className="text-sm text-muted">{record.last_login_at ? formatRelative(record.last_login_at) : "কখনো না"}</span> },
              {
                key: "actions",
                header: "কাজ",
                align: "right",
                cell: (record) => (
                  <span className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={record.id === identity.id || updateStatus.isPending}
                      onClick={() => updateStatus.mutate({ record, status: record.status === "active" ? "disabled" : "active" })}
                      className="h-8 rounded-lg border border-line px-2.5 text-sm disabled:opacity-40"
                    >
                      {record.status === "active" ? "বন্ধ করুন" : "চালু করুন"}
                    </button>
                    <button type="button" onClick={() => setResetTarget(record)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm">
                      <KeyRound className="size-3.5" /> পাসওয়ার্ড
                    </button>
                    <button type="button" disabled={revokeSessions.isPending} onClick={() => revokeSessions.mutate(record)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-sm" title="সব ডিভাইস থেকে লগআউট করিয়ে দিন">
                      <Shield className="size-3.5" /> লগআউট করান
                    </button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Section>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>নতুন অ্যাডমিন অ্যাকাউন্ট</DialogTitle>
            <DialogDescription>
              নতুন অ্যাডমিনকে একটি প্ল্যাটফর্ম অ্যাপে যুক্ত করুন। সব ঘর পূরণ করতে হবে।
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submitCreate}>
            <div className="space-y-2">
              <Label htmlFor="admin-email">
                ইমেইল <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="admin-email"
                type="email"
                required
                placeholder="admin@example.com"
                value={createForm.email}
                onChange={(event) => setCreateForm((current) => ({ ...current, email: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-name">
                নাম <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="admin-name"
                required
                placeholder="যেমন: রহিম উদ্দিন"
                value={createForm.display_name}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, display_name: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-platform-app">
                প্ল্যাটফর্ম অ্যাপ <span className="text-rose-500">*</span>
              </Label>
              {platformApps.isLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="size-4 animate-spin" />
                  অ্যাপের তালিকা লোড হচ্ছে…
                </div>
              ) : (platformApps.data || []).length === 0 ? (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  No platform apps found. Please create a platform app first in the{" "}
                  <a href="/admin/apps" className="underline font-semibold text-white">
                    প্ল্যাটফর্ম অ্যাপ
                  </a>{" "}
                  section.
                </div>
              ) : (
                <Select
                  value={createForm.platform_app_id}
                  onValueChange={(value) =>
                    setCreateForm((current) => ({ ...current, platform_app_id: value }))
                  }
                  required
                >
                  <SelectTrigger id="admin-platform-app">
                    <SelectValue placeholder="প্ল্যাটফর্ম অ্যাপ বেছে নিন" />
                  </SelectTrigger>
                  <SelectContent>
                    {(platformApps.data || []).map((app) => (
                      <SelectItem key={app.id} value={app.id}>
                        {app.app_name} ({app.package_name})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">
                অস্থায়ী পাসওয়ার্ড <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="admin-password"
                type="password"
                required
                minLength={12}
                placeholder="কমপক্ষে ১২ অক্ষর"
                value={createForm.password}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, password: event.target.value }))
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={create.isPending || !createForm.platform_app_id}
              >
                {create.isPending ? <Loader2 className="animate-spin" /> : null}
                Create account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(resetTarget)} onOpenChange={(open) => !open && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>পাসওয়ার্ড রিসেট</DialogTitle>
            <DialogDescription>
              Set a new temporary password for {resetTarget?.display_name}. All active sessions will be revoked.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submitReset}>
            <div className="space-y-2">
              <Label htmlFor="reset-password">নতুন অস্থায়ী পাসওয়ার্ড</Label>
              <Input
                id="reset-password"
                type="password"
                required
                minLength={12}
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={reset.isPending}>
                {reset.isPending ? <Loader2 className="animate-spin" /> : null}
                পাসওয়ার্ড রিসেট
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
