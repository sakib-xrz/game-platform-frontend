import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { InfoTip } from "./info-tip";

/** One key number with its plain meaning underneath. */
export function StatCard({ label, value, hint, explain, tone = "neutral", className }: { label: string; value: ReactNode; hint?: ReactNode; explain?: ReactNode; tone?: "neutral" | "profit" | "loss" | "warn"; className?: string }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl border bg-white px-4 py-4",
        tone === "profit" && "border-ledger/30",
        tone === "loss" && "border-loss/30",
        tone === "warn" && "border-coin/40",
        tone === "neutral" && "border-line",
        className,
      )}
    >
      <div className="flex items-center gap-1 text-sm text-muted">
        <span className="truncate">{label}</span>
        {explain && <InfoTip label={label}>{explain}</InfoTip>}
      </div>
      <div className="mt-1 text-2xl font-bold leading-tight text-navy">{value}</div>
      {hint && <p className="mt-1 text-sm leading-snug text-muted">{hint}</p>}
    </div>
  );
}
