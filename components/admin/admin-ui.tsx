"use client";

import { AlertTriangle, Check, CheckCircle2, ChevronDown, Copy, Loader2, LogIn, RefreshCw, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import * as Select from "@radix-ui/react-select";
import { StatusPill } from "@/components/admin/status-pill";
import { describeAdminError } from "@/lib/admin-error-notify";

export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="admin-page-header"><div><span className="admin-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function MetricCard({ label, value, hint, tone = "" }: { label: string; value: string; hint: string; tone?: string }) {
  return <article className={`admin-metric-card ${tone}`}><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>;
}

export function LoadingState({ label = "তথ্য লোড হচ্ছে…" }: { label?: string }) {
  return <div className="admin-loading"><Loader2 className="admin-spin" />{label}</div>;
}

export function ErrorState({ message, error, onRetry }: { message?: string; error?: unknown; onRetry?: () => void }) {
  if (error !== undefined && error !== null) return <AdminErrorAlert error={error} onRetry={onRetry} />;
  return <div className="admin-error-state"><AlertTriangle /><div><strong>এই অংশটি লোড করা যায়নি</strong><p>{message}</p>{onRetry && <button onClick={onRetry}><RefreshCw /> আবার চেষ্টা করুন</button>}</div></div>;
}

/** Bangla error box: what happened, what to do next, field problems and request id. */
export function AdminErrorAlert({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const info = describeAdminError(error);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  return <div className="admin-error-state" role="alert" style={compact ? { margin: "12px 0" } : undefined}>
    <AlertTriangle />
    <div>
      <strong>{info.title}</strong>
      <p>{info.detail}</p>
      <p><b>এখন কী করবেন:</b> {info.next}</p>
      {info.fields.length > 0 && <ul style={{ margin: "0 0 11px", paddingLeft: 18, fontSize: 11 }}>{info.fields.map((field) => <li key={field.path}><b>{field.label}:</b> {field.messages.join(", ")}</li>)}</ul>}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {info.action === "relogin" && <button onClick={() => router.push("/admin/login")}><LogIn /> আবার লগইন করুন</button>}
        {onRetry && info.action !== "relogin" && <button onClick={onRetry}><RefreshCw /> আবার চেষ্টা করুন</button>}
        {info.requestId && <button onClick={() => { void navigator.clipboard?.writeText(info.requestId!); setCopied(true); }}><Copy /> {copied ? "কপি হয়েছে" : `রিকোয়েস্ট আইডি কপি (${info.requestId.slice(0, 8)}…)`}</button>}
      </div>
    </div>
  </div>;
}

export function ConfirmDialog({ trigger, title, description, confirmLabel, confirmDisabled, destructive, onConfirm, children }: { trigger: ReactNode; title: string; description: string; confirmLabel: string; confirmDisabled?: boolean; destructive?: boolean; onConfirm: () => Promise<unknown> | void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  return <Dialog.Root><Dialog.Trigger asChild>{trigger}</Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="admin-dialog-overlay" /><Dialog.Content className="admin-dialog"><Dialog.Close className="admin-dialog__close" aria-label="বন্ধ করুন"><X /></Dialog.Close><Dialog.Title>{title}</Dialog.Title><Dialog.Description>{description}</Dialog.Description>{children}<div className="admin-dialog__actions"><Dialog.Close asChild><button className="admin-secondary-button">বাতিল</button></Dialog.Close><button className={`admin-primary-button ${destructive ? "is-danger" : ""}`} disabled={busy || confirmDisabled} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>{busy ? <Loader2 className="admin-spin" /> : <CheckCircle2 />}{confirmLabel}</button></div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}

export function AdminSelect({ value, onValueChange, label, options, disabled }: { value: string; onValueChange: (value: string) => void; label: string; options: Array<{ value: string; label: string }>; disabled?: boolean }) {
  return <Select.Root value={value} onValueChange={onValueChange} disabled={disabled}>
    <Select.Trigger className="admin-select-trigger" aria-label={label}><Select.Value /><Select.Icon><ChevronDown /></Select.Icon></Select.Trigger>
    <Select.Portal><Select.Content className="admin-select-content" position="popper" sideOffset={6}><Select.Viewport>{options.map((option) => <Select.Item className="admin-select-item" value={option.value} key={option.value}><Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator className="admin-select-item__check"><Check /></Select.ItemIndicator></Select.Item>)}</Select.Viewport></Select.Content></Select.Portal>
  </Select.Root>;
}

export { StatusPill };
