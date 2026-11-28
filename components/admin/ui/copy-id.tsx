"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** A long record ID shown short (first and last characters) with a one-tap copy. */
export function CopyId({ id, label, className }: { id: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const short = id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
  return (
    <button
      type="button"
      title={id}
      aria-label={`${label} কপি করুন: ${id}`}
      onClick={(event) => {
        event.stopPropagation();
        void navigator.clipboard?.writeText(id);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className={cn("inline-flex max-w-full items-center gap-1 rounded-md bg-paper px-1.5 py-0.5 text-xs text-muted hover:text-navy", className)}
    >
      <span className="shrink-0">{label}</span>
      <code className="truncate font-medium text-navy">{short}</code>
      {copied ? <Check className="size-3 shrink-0 text-ledger" /> : <Copy className="size-3 shrink-0" />}
    </button>
  );
}
