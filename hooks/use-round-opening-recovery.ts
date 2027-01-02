import { useEffect } from "react";
import type { GreedySnapshot } from "@/types/greedy";
import type { TeenPattiSnapshot } from "@/types/teen-patti";

// A close notification can fetch the gap between rounds. If the open
// notification is lost, don't leave the board waiting for the 20s poll.
export function useRoundOpeningRecovery(
  snapshot: GreedySnapshot | TeenPattiSnapshot | null,
  offset: number,
  recover: (reason: string) => Promise<void>,
) {
  const running = snapshot?.runtime.status === "running" && snapshot.game.status === "active";
  const round = snapshot?.round;
  const gap = !round || round.status === "closed";
  const resultEnd = round?.result?.revealed_at
    ? Date.parse(round.result.revealed_at) + round.result_duration_ms - offset
    : null;

  useEffect(() => {
    if (!running || (!gap && !resultEnd)) return;
    const delay = gap ? 0 : Math.max(0, Number(resultEnd) - Date.now());
    const timers = [350, 1000].map(ms => window.setTimeout(() => {
      if (document.visibilityState === "visible") void recover("round-opening");
    }, delay + ms));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [running, gap, resultEnd, recover]);
}
