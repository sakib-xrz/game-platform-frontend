"use client";

import type { DemoSpecialType } from "@/hooks/use-demo-greedy-game";

const LABELS: Record<DemoSpecialType, string> = {
  SALAD: "🥗 Salad",
  PIZZA: "🍕 Pizza",
  FRUITS: "🍌 Fruits",
  JACKPOT: "👑 Jackpot",
};

/** Demo only: make the next draw a special round, without waiting for chance. */
export function DemoSpecialControls({
  types,
  pending,
  onTrigger,
}: {
  types: DemoSpecialType[];
  pending: DemoSpecialType | null;
  onTrigger: (type: DemoSpecialType | null) => void;
}) {
  if (!types.length) return null;
  return (
    <div className="demo-special-controls" role="group" aria-label="Demo: next special round">
      <span>{pending ? `Next draw: ${LABELS[pending]}` : "Demo · next draw"}</span>
      {types.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={pending === type}
          onClick={() => onTrigger(pending === type ? null : type)}
        >
          {LABELS[type]}
        </button>
      ))}
    </div>
  );
}
