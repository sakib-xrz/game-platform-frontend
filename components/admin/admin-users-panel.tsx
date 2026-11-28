"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppWindow, KeyRound, Loader2, Plus, RefreshCw, Shield, UserCog } from "lucide-react";
import { toast } from "sonner";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    return (
      <Alert variant="warning">
        <AlertTitle>অনুমতি নেই</AlertTitle>
        <AlertDescription>আপনার অ্যাডমিন অ্যাকাউন্ট ব্যবস্থাপনার অনুমতি নেই।</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">অ্যাকাউন্ট ব্যবস্থাপনা</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">অ্যাডমিন ব্যবস্থাপনা</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            প্ল্যাটফর্ম অ্যাপের জন্য অ্যাডমিন অ্যাকাউন্ট তৈরি ও পরিচালনা করুন।
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus />
          নতুন অ্যাডমিন
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>মোট অ্যাকাউন্ট</CardDescription>
            <CardTitle className="text-3xl">{visibleAdmins.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>সক্রিয় অ্যাডমিন</CardDescription>
            <CardTitle className="text-3xl">
              {visibleAdmins.filter((item) => item.status === "active").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>প্ল্যাটফর্ম অ্যাপ</CardDescription>
            <CardTitle className="text-3xl">{(platformApps.data || []).length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="size-5" />
              অ্যাডমিন অ্যাকাউন্ট
            </CardTitle>
            <CardDescription>
              প্যানেলে ঢোকার অনুমতিপ্রাপ্ত অ্যাডমিনরা।
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => refresh()} disabled={admins.isFetching}>
            {admins.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {admins.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" />
              অ্যাডমিনদের তালিকা লোড হচ্ছে…
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>অ্যাডমিন</TableHead>
                  <TableHead>নির্ধারিত অ্যাপ</TableHead>
                  <TableHead>অবস্থা</TableHead>
                  <TableHead className="text-right">কাজ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleAdmins.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{record.display_name}</p>
                        <p className="text-xs text-slate-500">{record.email}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      {record.platform_app ? (
                        <div>
                          <Badge variant="secondary" className="font-medium">
                            <AppWindow className="mr-1 size-3" />
                            {record.platform_app.app_name}
                          </Badge>
                          <p className="mt-0.5 text-xs text-slate-500">{record.platform_app.package_name}</p>
                        </div>
                      ) : (
                        <Badge variant="outline" className="text-slate-400 capitalize">
                          {roleLabel(record.role)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          record.status === "active"
                            ? "success"
                            : record.status === "locked"
                              ? "warning"
                              : "secondary"
                        }
                        className="capitalize"
                      >
                        {record.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={record.id === identity.id || updateStatus.isPending}
                          onClick={() =>
                            updateStatus.mutate({
                              record,
                              status: record.status === "active" ? "disabled" : "active",
                            })
                          }
                        >
                          {record.status === "active" ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setResetTarget(record)}>
                          <KeyRound className="size-4" />
                          পাসওয়ার্ড রিসেট
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={revokeSessions.isPending}
                          onClick={() => revokeSessions.mutate(record)}
                        >
                          <Shield className="size-4" />
                          সব সেশন বন্ধ করুন
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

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
