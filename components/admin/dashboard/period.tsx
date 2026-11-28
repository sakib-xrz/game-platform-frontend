"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

const DHAKA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD of an instant in Asia/Dhaka (the server's business day). */
export const dhakaDate = (date: Date = new Date()) => DHAKA_DATE.format(date);
const daysAgo = (days: number) => dhakaDate(new Date(Date.now() - days * 86_400_000));

export type Period = { preset: PresetId | "custom"; from: string; to: string };
type PresetId = "today" | "7d" | "30d" | "month";

const PRESETS: Array<{ id: PresetId; label: string; range: () => { from: string; to: string } }> = [
  { id: "today", label: "আজ", range: () => ({ from: dhakaDate(), to: dhakaDate() }) },
  { id: "7d", label: "শেষ 7 দিন", range: () => ({ from: daysAgo(6), to: dhakaDate() }) },
  { id: "30d", label: "শেষ 30 দিন", range: () => ({ from: daysAgo(29), to: dhakaDate() }) },
  { id: "month", label: "এই মাস", range: () => ({ from: `${dhakaDate().slice(0, 7)}-01`, to: dhakaDate() }) },
];

export const defaultPeriod = (): Period => ({ preset: "month", ...PRESETS[3]!.range() });

export const periodLabel = (period: Period): string =>
  PRESETS.find((preset) => preset.id === period.preset)?.label ?? `${period.from} থেকে ${period.to}`;

/** Preset chips plus an optional custom range. Sticks under the header on phones. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (period: Period) => void }) {
  const [custom, setCustom] = useState({ from: value.from, to: value.to });
  const [showCustom, setShowCustom] = useState(value.preset === "custom");
  const invalid = custom.from > custom.to;

  return (
    <div className="sticky top-16 z-10 -mx-4 mb-6 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="কোন সময়ের হিসাব">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={value.preset === preset.id}
            onClick={() => { setShowCustom(false); onChange({ preset: preset.id, ...preset.range() }); }}
            className={cn(
              "h-9 shrink-0 rounded-full border px-4 text-sm font-medium",
              value.preset === preset.id ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-navy/40",
            )}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={value.preset === "custom"}
          aria-expanded={showCustom}
          onClick={() => setShowCustom((open) => !open)}
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium",
            value.preset === "custom" ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-navy/40",
          )}
        >
          <CalendarDays className="size-4" /> নিজে বাছুন
        </button>
      </div>
      {showCustom && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(event) => { event.preventDefault(); if (!invalid) onChange({ preset: "custom", ...custom }); }}
        >
          <label className="text-sm">
            <span className="mb-1 block text-muted">শুরু</span>
            <input type="date" value={custom.from} max={dhakaDate()} onChange={(event) => setCustom({ ...custom, from: event.target.value })} className="h-9 rounded-lg border border-line bg-white px-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">শেষ</span>
            <input type="date" value={custom.to} max={dhakaDate()} onChange={(event) => setCustom({ ...custom, to: event.target.value })} className="h-9 rounded-lg border border-line bg-white px-2" />
          </label>
          <button type="submit" disabled={invalid} className="h-9 rounded-lg bg-navy px-4 text-sm font-medium text-white disabled:opacity-50">দেখান</button>
          {invalid && <p className="w-full text-sm text-loss">শুরুর তারিখ শেষের তারিখের পরে হতে পারে না।</p>}
        </form>
      )}
    </div>
  );
}

export const periodQuery = (period: Period, extra: Record<string, string> = {}) => {
  const params = new URLSearchParams({ from_date: period.from, to_date: period.to, ...extra });
  return `?${params.toString()}`;
};
