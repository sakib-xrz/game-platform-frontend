"use client";

import { useLayoutEffect, useRef } from "react";
import {
  advanceGreedyDrawMotion,
  greedyDrawMotionIndex,
  greedyDrawPlan,
  resolveGreedyDrawStopIndex,
  type GreedyDrawMotion,
} from "@/lib/greedy-draw-focus";

type DrawFocusArgs = {
  roundId?: string;
  isDrawing: boolean;
  durationMs: number;
  winningOptionIndex?: number | null;
  winnerId?: string | null;
  options: Array<{ id: string }>;
  drawingStartedAt?: string | null;
  resultRevealAt?: string | null;
  serverOffsetMs?: number;
  specialSide?: "left" | "right" | null;
  playSound: (cue: "tick") => void;
};

function setActive(node: HTMLElement, active: boolean) {
  node.toggleAttribute("data-draw-active", active);
  const button = node.querySelector("button");
  if (active) button?.setAttribute("aria-current", "step");
  else button?.removeAttribute("aria-current");
}

/**
 * React owns the board, bets and results. Only these two transient attributes
 * belong to the animation. Commit them together before paint without scheduling
 * a screen render for every tick, or queueing ticks behind snapshot renders.
 */
export function useGreedyDrawFocus({
  roundId,
  isDrawing,
  durationMs,
  winningOptionIndex,
  winnerId,
  options,
  drawingStartedAt,
  resultRevealAt,
  serverOffsetMs = 0,
  specialSide,
  playSound,
}: DrawFocusArgs) {
  const board = useRef<HTMLElement>(null);
  const draw = useRef<{
    key: string;
    start: number;
    motion: GreedyDrawMotion | null;
    active: HTMLElement | null;
    index: number;
  } | null>(null);
  const optionCount = options.length;
  const stopIndex = specialSide
    ? null
    : resolveGreedyDrawStopIndex({
        winningOptionIndex,
        winnerId,
        options,
      });
  const key = roundId ?? drawingStartedAt ?? resultRevealAt ?? "";

  // A snapshot correction restarts scheduling, but the current card must
  // stay lit. Clear it only on phase/round changes or unmount.
  useLayoutEffect(() => {
    return () => {
      if (draw.current?.active) setActive(draw.current.active, false);
      draw.current = null;
    };
  }, [key, isDrawing, optionCount]);

  useLayoutEffect(() => {
    if (!isDrawing || !optionCount) return;
    if (draw.current?.key !== key) {
      draw.current = {
        key,
        start: Date.now() + serverOffsetMs,
        motion: null,
        active: null,
        index: -1,
      };
    }
    const state = draw.current;
    const plan = greedyDrawPlan({
      optionCount,
      durationMs,
      stopIndex,
      drawingStartedAt,
      resultRevealAt,
      serverOffsetMs,
      localStartMs: state.start,
      specialSide,
      drawingMs: Math.max(0, state.start + durationMs - Date.now() - serverOffsetMs),
    });
    if (!plan) return;
    // Parse server timestamps once per snapshot correction. Measure card
    // dwell on the monotonic clock, independent of server offset changes.
    const deadline = Date.now() + plan.revealInMs;
    let frameId: number;
    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const root = board.current;
      if (!root || document.hidden) return;
      const { active } = state;
      if (
        active?.isConnected &&
        state.motion?.finalIndex === plan.finalIndex &&
        plan.finalIndex >= 0 &&
        state.motion.step === state.motion.goal
      ) {
        return;
      }
      plan.revealInMs = deadline - Date.now();
      const motion = advanceGreedyDrawMotion(state.motion, plan, performance.now());
      const landed = motion.step === motion.goal && plan.finalIndex >= 0;
      // If a suspension consumes the rest of the draw, let the actual result
      // replace the running light. Never animate a jump to make up lost time.
      if (!landed && plan.revealInMs <= 0) {
        if (active) setActive(active, false);
        state.active = null;
        state.index = -1;
        return;
      }
      const index = greedyDrawMotionIndex(motion, plan);
      const changed = state.index !== index;
      if (changed || !active?.isConnected) {
        const node = root.querySelector<HTMLElement>(`[data-draw-index="${index}"]`);
        if (!node) return;
        if (active) setActive(active, false);
        setActive(node, true);
        state.active = node;
      }
      state.index = index;
      state.motion = motion;
      if (changed) playSound("tick");
    };
    if (state.motion) frameId = window.requestAnimationFrame(animate);
    else animate();
    return () => window.cancelAnimationFrame(frameId);
  }, [
    key,
    isDrawing,
    optionCount,
    durationMs,
    stopIndex,
    drawingStartedAt,
    resultRevealAt,
    serverOffsetMs,
    specialSide,
    playSound,
  ]);
  return board;
}
