"use client";

import { useEffect, useState } from "react";

function remainingMsFrom(targetIso: string | null | undefined, serverOffsetMs: number): number {
  if (!targetIso) return 0;
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, targetMs - Date.now() - serverOffsetMs);
}

/**
 * Milliseconds left until `targetIso`, re-rendering every 100 ms for on-screen
 * countdowns. The timer stops once it reaches 0 (the value stays 0 after that).
 */
export function useCountdown(
  targetIso: string | null | undefined,
  serverOffsetMs: number,
  durationMs = Infinity,
): number {
  const [, setTick] = useState(0);

  useEffect(() => {
    const tick = () => setTick((value) => value + 1);
    tick();
    if (!targetIso || remainingMsFrom(targetIso, serverOffsetMs) <= 0) return;
    const timer = window.setInterval(() => {
      tick();
      if (remainingMsFrom(targetIso, serverOffsetMs) <= 0) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [targetIso, serverOffsetMs]);

  // A slightly slow clock estimate must not show 31 for a 30s window.
  return Math.min(durationMs, remainingMsFrom(targetIso, serverOffsetMs));
}

/**
 * Whether time is still left until `targetIso`. Re-renders only once, at the
 * moment it runs out, instead of every 100 ms: use it in large screens that
 * only need "still open?" and not the number of seconds.
 */
export function useCountdownActive(targetIso: string | null | undefined, serverOffsetMs: number): boolean {
  const [tick, setTick] = useState(0);
  const remainingMs = remainingMsFrom(targetIso, serverOffsetMs);

  useEffect(() => {
    if (!targetIso) return;
    const ms = remainingMsFrom(targetIso, serverOffsetMs);
    if (ms <= 0) return;
    // If the timer fires a hair early, the next render schedules it again.
    const timer = window.setTimeout(() => setTick((value) => value + 1), ms + 5);
    return () => window.clearTimeout(timer);
  }, [targetIso, serverOffsetMs, tick]);

  return remainingMs > 0;
}
