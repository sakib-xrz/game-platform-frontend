import { Fragment, type ReactNode } from "react";
import { formatCoins, formatCoinsShort, moneyTone } from "@/lib/admin-format";
import { cn } from "@/lib/utils";

type Numeric = string | number | bigint;

export type LedgerTerm = {
  label: string;
  value: Numeric;
  /** How this term combines with the running total. The first term has none. */
  op?: "+" | "−";
  /** One short line on what this number is. */
  note?: string;
};

/**
 * The console's signature: a money result written out as the sum that
 * produced it, e.g. বেট − প্লেয়ারকে ফেরত − রিফান্ড = লাভ. Shown wherever a
 * profit figure appears so nobody has to trust an unexplained number.
 * Wraps into a vertical ledger on narrow screens.
 */
export function LedgerEquation({ terms, resultLabel, result, caption, className }: { terms: LedgerTerm[]; resultLabel: string; result: Numeric; caption?: ReactNode; className?: string }) {
  const tone = moneyTone(result);
  return (
    <figure className={cn("rounded-2xl border border-line bg-white", className)}>
      <div className="flex flex-col divide-y divide-line md:flex-row md:items-stretch md:divide-x md:divide-y-0">
        {terms.map((term, index) => (
          <Fragment key={term.label}>
            <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 md:flex-col md:items-start md:gap-1 md:px-5 md:py-4">
              <span className="w-5 shrink-0 text-center text-xl font-semibold text-muted md:hidden" aria-hidden="true">{index === 0 ? "" : term.op}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm text-muted">
                  {index > 0 && <span className="mr-1 hidden font-semibold md:inline" aria-hidden="true">{term.op}</span>}
                  {term.label}
                </div>
                <div className="text-xl font-semibold text-navy" title={`${formatCoins(term.value)} কয়েন`}>{formatCoinsShort(term.value)}</div>
                {term.note && <div className="text-xs leading-snug text-muted">{term.note}</div>}
              </div>
            </div>
          </Fragment>
        ))}
        <div
          className={cn(
            "flex min-w-0 flex-1 items-center gap-3 px-4 py-3 md:flex-col md:items-start md:gap-1 md:px-5 md:py-4",
            tone === "profit" && "bg-ledger-soft",
            tone === "loss" && "bg-loss-soft",
            tone === "zero" && "bg-paper",
            "rounded-b-2xl md:rounded-b-none md:rounded-r-2xl",
          )}
        >
          <span className="w-5 shrink-0 text-center text-xl font-semibold text-muted md:hidden" aria-hidden="true">=</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm text-muted">
              <span className="mr-1 hidden font-semibold md:inline" aria-hidden="true">=</span>
              {tone === "loss" ? resultLabel.replace("লাভ", "লস") : resultLabel}
            </div>
            <div
              className={cn("text-2xl font-bold", tone === "profit" && "text-ledger", tone === "loss" && "text-loss", tone === "zero" && "text-navy")}
              title={`${formatCoins(result)} কয়েন`}
            >
              {formatCoinsShort(result)}
            </div>
          </div>
        </div>
      </div>
      {caption && <figcaption className="border-t border-line px-4 py-2.5 text-sm text-muted md:px-5">{caption}</figcaption>}
    </figure>
  );
}
