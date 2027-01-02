"use client";

import clsx from "clsx";
import { useCountdown } from "@/hooks/use-countdown";
import {
  getCenterStageDisplay,
  resolveRoundLockEndsAt,
} from "@/lib/greedy-phase";
import type { RoundStatus, SnapshotRound } from "@/types/greedy";

export function CenterStage({
  round,
  effectivePhase: providedEffectivePhase,
  serverOffsetMs,
}: {
  round: SnapshotRound | null;
  effectivePhase?: RoundStatus | null;
  serverOffsetMs: number;
}) {
  const bettingMs = useCountdown(round?.betting_ends_at, serverOffsetMs, round?.betting_duration_ms);
  const lockEndsAt = resolveRoundLockEndsAt(round);
  const lockMs = useCountdown(lockEndsAt, serverOffsetMs);
  const drawingMs = useCountdown(round?.result_reveal_at, serverOffsetMs);

  const effectivePhase: RoundStatus | null =
    providedEffectivePhase !== undefined
      ? providedEffectivePhase
      : !round
        ? null
        : round.status === "betting_open" &&
            (!round.betting_ends_at || bettingMs <= 0)
          ? "betting_locked"
          : round.status;

  const { label, value, isBetting, isDrawing } = getCenterStageDisplay({
    round,
    effectivePhase,
    bettingRemainingMs: bettingMs,
    lockRemainingMs: lockMs,
    drawingRemainingMs: drawingMs,
  });

  return (
    <div
      className={clsx(
        "center-stage",
        isBetting && "center-stage--betting",
        isDrawing && "center-stage--drawing",
      )}
    >
      <div className="center-stage__inner">
        {/* Decorative food-wheel centerpiece; outcome artwork remains server-driven in the result UI. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/greedy/center-feast.webp"
          alt=""
          aria-hidden="true"
          className="center-stage__platter"
        />
        <div className="center-stage__copy">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      </div>
    </div>
  );
}
