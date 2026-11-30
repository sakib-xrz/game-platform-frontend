"use client";

import { ArrowRight, CheckCircle2, Wand2 } from "lucide-react";
import { changeLabel, formatChangeValue, meetsChange } from "@/lib/outcome-plan";
import type { SuggestedChange } from "@/types/admin";

/** "Field: now → needed" for every setting a reminder needs. */
export function SuggestedChangeList({ changes }: { changes: SuggestedChange[] }) {
  return (
    <ul className="space-y-2">
      {changes.map((change) => {
        const { form, field } = changeLabel(change);
        return (
          <li key={`${change.target}.${change.field}`} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
            <p className="text-xs text-muted">{form}</p>
            <p className="font-medium text-navy">{field}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>এখন {formatChangeValue(change, change.current)}</span>
              <ArrowRight className="size-4 shrink-0 text-coin" aria-hidden="true" />
              <strong className="text-navy">
                {change.suggested === null ? "আপনি যা চান" : `${change.at_least ? "কমপক্ষে " : ""}${formatChangeValue(change, change.suggested)}`}
              </strong>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Shown inside the highlighted field: what to enter, and a button that fills it in. */
export function FieldSuggestion({ change, value, saved, disabled, onApply }: { change: SuggestedChange; value: unknown; saved: unknown; disabled: boolean; onApply: (value: string | number | boolean) => void }) {
  const { suggested } = change;
  if (suggested === null) return <p className="mt-2 text-sm font-medium text-coin">এই ঘরে আপনার পছন্দের মান দিন।</p>;
  if (meetsChange(change, value)) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-ledger" aria-live="polite">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
        {meetsChange(change, saved) ? "ঠিক আছে, সেভ করা আছে" : "মান ঠিক আছে, এখন কারণ লিখে সেভ করুন"}
      </p>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span>দিতে হবে: <strong>{change.at_least && "কমপক্ষে "}{formatChangeValue(change, suggested)}</strong></span>
      <button type="button" disabled={disabled} onClick={() => onApply(suggested)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-coin px-3 font-medium text-white disabled:opacity-40">
        <Wand2 className="size-4" aria-hidden="true" /> এই মান বসান
      </button>
    </div>
  );
}
