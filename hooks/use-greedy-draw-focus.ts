"use client";

import { useEffect, useRef, useState } from "react";
import {
  advanceGreedyDrawMotion,
  greedyDrawMotionStep,
  greedyDrawPlan,
  greedyDrawStepIndex,
  resolveGreedyDrawStopIndex,
  type GreedyDrawMotion,
} from "@/lib/greedy-draw-focus";

type DrawFocusArgs = {
  isDrawing: boolean;
  optionCount: number;
  durationMs: number;
  drawingMs: number;
  winningOptionIndex?: number | null;
  winnerId?: string | null;
  options: Array<{ id: string }>;
  drawingStartedAt?: string | null;
  resultRevealAt?: string | null;
  serverOffsetMs?: number;
  /** Special round: the draw lands on this corner label instead of an option. */
  specialSide?: "left" | "right" | null;
};

type DrawState = { key: string; index: number };

/**
 * Drives the wheel/card highlight on every animation frame while drawing.
 * The highlight always starts on the first card and moves one card at a time
 * in wheel order (never skipping, never reversing), with a speed-based motion
 * (ramp up, capped cruise, even braking) that rests on the winner at the
 * reveal, then holds on the winner
 * until the next round clears the stop index. Timing comes from the round's
 * server timestamps, so any draw duration set in admin is followed as is.
 */
export function useGreedyDrawFocus({
  isDrawing,
  optionCount,
  durationMs,
  drawingMs,
  winningOptionIndex,
  winnerId,
  options,
  drawingStartedAt,
  resultRevealAt,
  serverOffsetMs = 0,
  specialSide = null,
}: DrawFocusArgs): number {
  const drawStopIndex = specialSide
    ? null
    : resolveGreedyDrawStopIndex({
        winningOptionIndex,
        winnerId,
        options,
      });
  const cornerIndex = specialSide
    ? Math.min(optionCount, 8) + (specialSide === "right" ? 1 : 0)
    : null;
  const heldIndex = cornerIndex ?? (drawStopIndex !== null ? drawStopIndex : -1);

  const drawKey = `${drawingStartedAt ?? ""}|${resultRevealAt ?? ""}`;

  const drawingMsRef = useRef(drawingMs);
  useEffect(() => {
    drawingMsRef.current = drawingMs;
  }, [drawingMs]);

  // Server-clock time this client first saw the current draw.
  const localStartRef = useRef<{ key: string; at: number } | null>(null);
  // Highlight motion survives effect restarts (winner learned, clock
  // corrected) so a plan change only adjusts speed, never restarts the walk.
  const motionRef = useRef<{ key: string; motion: GreedyDrawMotion } | null>(null);
  const [state, setState] = useState<DrawState | null>(null);

  useEffect(() => {
    if (!isDrawing) return;

    if (localStartRef.current?.key !== drawKey) {
      localStartRef.current = {
        key: drawKey,
        at: Date.now() + serverOffsetMs,
      };
    }
    const localStartMs = localStartRef.current.at;

    let frameId = 0;
    const tick = () => {
      const plan = greedyDrawPlan({
        optionCount,
        durationMs,
        drawingMs: drawingMsRef.current,
        stopIndex: drawStopIndex,
        drawingStartedAt,
        resultRevealAt,
        serverOffsetMs,
        localStartMs,
        specialSide,
      });
      if (plan) {
        const now = performance.now();
        const previous = motionRef.current?.key === drawKey ? motionRef.current.motion : null;
        const motion = advanceGreedyDrawMotion(previous, plan, now);
        motionRef.current = { key: drawKey, motion };
        const index = greedyDrawStepIndex(greedyDrawMotionStep(motion, plan), plan);
        setState((prev) => (
          prev && prev.key === drawKey && prev.index === index
            ? prev
            : { key: drawKey, index }
        ));
      }
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [
    isDrawing,
    drawKey,
    optionCount,
    durationMs,
    drawStopIndex,
    drawingStartedAt,
    resultRevealAt,
    serverOffsetMs,
    specialSide,
  ]);

  if (!isDrawing) return heldIndex;
  // First frame of a new draw: show nothing rather than last round's winner.
  return state && state.key === drawKey ? state.index : -1;
}
