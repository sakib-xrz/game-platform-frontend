import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCoins, formatCoinsShort, moneyTone } from "@/lib/admin-format";
import { cn } from "@/lib/utils";

type Numeric = string | number | bigint | null | undefined;

/** Coins with the full number available on hover (short form by default). */
export function Coins({ value, short = true, className }: { value: Numeric; short?: boolean; className?: string }) {
  return (
    <span className={cn("whitespace-nowrap", className)} title={`${formatCoins(value)} কয়েন`}>
      {short ? formatCoinsShort(value) : formatCoins(value)}
    </span>
  );
}

/**
 * Company profit or loss. Never relies on colour alone: shows an arrow and
 * the word লাভ / লস next to the amount.
 */
export function ProfitLoss({ value, short = true, showWord = true, className }: { value: Numeric; short?: boolean; showWord?: boolean; className?: string }) {
  const tone = moneyTone(value);
  const Icon = tone === "loss" ? ArrowDownRight : ArrowUpRight;
  const abs = typeof value === "string" ? value.replace(/^-/, "") : typeof value === "bigint" ? (value < 0n ? -value : value) : typeof value === "number" ? Math.abs(value) : value;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap font-semibold",
        tone === "profit" && "text-ledger",
        tone === "loss" && "text-loss",
        tone === "zero" && "text-muted",
        className,
      )}
      title={`${formatCoins(value)} কয়েন`}
    >
      {tone !== "zero" && <Icon className="size-[1em] shrink-0" aria-hidden="true" />}
      {showWord && tone !== "zero" && <span>{tone === "profit" ? "লাভ" : "লস"}</span>}
      <span>{short ? formatCoinsShort(abs) : formatCoins(abs)}</span>
    </span>
  );
}
