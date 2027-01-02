import type { AdminRoundSummary } from "@/types/admin";

export const defaultTiming = {
  betting_duration_ms: 30_000,
  lock_duration_ms: 1_000,
  drawing_duration_ms: 10_000,
  result_duration_ms: 5_000,
};

export type RoundTiming = typeof defaultTiming;

export const timingFields = [
  { name: "betting_duration_ms", label: "বেটের সময়", min: 3, max: 120 },
  { name: "lock_duration_ms", label: "বেট লক", min: 0.25, max: 10 },
  { name: "drawing_duration_ms", label: "ড্রয়ের সময়", min: 1, max: 30 },
  { name: "result_duration_ms", label: "ফলাফল দেখানোর সময়", min: 1, max: 30 },
] as const;

type Sample = Pick<AdminRoundSummary, "round_number" | "status" | "closed_at" | "betting_started_at" | "config_version">;

// Latest first. Only count consecutive rounds under the same published settings.
export function roundAverages(rounds: Sample[], configId: string) {
  let count = 0, gap = 0, cycle = 0;
  for (let i = 1; i < rounds.length && count < 10; i++) {
    const current = rounds[i], next = rounds[i - 1];
    if (current.config_version.id !== configId || next.config_version.id !== configId ||
        current.status !== "closed" || !current.closed_at || !current.betting_started_at ||
        !next.betting_started_at || BigInt(current.round_number) + 1n !== BigInt(next.round_number)) continue;
    const start = Date.parse(current.betting_started_at);
    const end = Date.parse(current.closed_at);
    const reopen = Date.parse(next.betting_started_at);
    if (!(start < end && end <= reopen)) continue;
    count++;
    gap += reopen - end;
    cycle += reopen - start;
  }
  return count ? { count, gap: Math.round(gap / count), cycle: Math.round(cycle / count) } : null;
}
