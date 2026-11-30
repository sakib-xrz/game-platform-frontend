"use client";

import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  LogIn,
  RefreshCw,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import * as Select from "@radix-ui/react-select";
import { describeAdminError } from "@/lib/admin-error-notify";
import { cn } from "@/lib/utils";

/** Bangla error box: what happened, what to do next, field problems and request id. */
export function AdminErrorAlert({
  error,
  onRetry,
  compact,
}: {
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const info = describeAdminError(error);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  return (
    <div
      role="alert"
      className={cn(
        "flex gap-3 rounded-2xl border border-loss/30 bg-loss-soft p-4",
        compact ? "my-3" : "my-6",
      )}
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-loss" />
      <div className="min-w-0">
        <p className="font-semibold text-loss">{info.title}</p>
        <p className="mt-0.5 text-sm text-navy">{info.detail}</p>
        <p className="mt-1 text-sm text-navy">
          <span className="font-semibold">এখন কী করবেন:</span> {info.next}
        </p>
        {info.fields.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-sm">
            {info.fields.map((field) => (
              <li key={field.path}>
                <span className="font-medium">{field.label}:</span>{" "}
                {field.messages.join(", ")}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-loss">
          {info.action === "relogin" && (
            <button
              type="button"
              onClick={() => router.push("/admin/login")}
              className="inline-flex items-center gap-1"
            >
              <LogIn className="size-4" /> আবার লগইন করুন
            </button>
          )}
          {onRetry && info.action !== "relogin" && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1"
            >
              <RefreshCw className="size-4" /> আবার চেষ্টা করুন
            </button>
          )}
          {info.requestId && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(info.requestId!);
                setCopied(true);
              }}
              className="inline-flex items-center gap-1"
            >
              <Copy className="size-4" />{" "}
              {copied
                ? "কপি হয়েছে"
                : "সাপোর্টের জন্য রিকোয়েস্ট আইডি কপি করুন"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Confirmation for actions that are hard to undo. Closes itself when the action succeeds. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  confirmDisabled,
  destructive,
  onConfirm,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  confirmDisabled?: boolean;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/40" />
        <Dialog.Content className="admin-console fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
          <Dialog.Close
            className="absolute right-3 top-3 grid size-8 place-items-center rounded-full hover:bg-paper"
            aria-label="বন্ধ করুন"
          >
            <X className="size-4" />
          </Dialog.Close>
          <Dialog.Title className="pr-8 text-lg font-semibold">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">
            {description}
          </Dialog.Description>
          {children && <div className="mt-4">{children}</div>}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Dialog.Close asChild>
              <button
                type="button"
                className="h-11 rounded-xl border border-line px-4"
              >
                ফিরে যান
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={busy || confirmDisabled}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 font-medium text-white disabled:opacity-40",
                destructive ? "bg-loss" : "bg-navy",
              )}
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminSelect({
  value,
  onValueChange,
  label,
  options,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
}) {
  return (
    <Select.Root
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
    >
      <Select.Trigger
        aria-label={label}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 text-left text-[15px] disabled:opacity-50 data-placeholder:text-muted"
      >
        <span className="truncate">
          <Select.Value />
        </span>
        <Select.Icon className="flex shrink-0 items-center">
          <ChevronDown className="size-4 text-muted" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          className="admin-console z-50 max-h-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-line bg-white p-1 shadow-xl"
        >
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={option.value}
                className="relative flex min-h-9 cursor-pointer select-none items-center rounded-lg py-1.5 pl-3 pr-8 text-[15px] outline-none data-highlighted:bg-paper data-[state=checked]:font-medium"
              >
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="absolute right-2.5 grid place-items-center">
                  <Check className="size-4 text-ledger" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
