"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GreedySnapshot } from "@/types/greedy";
import {
  advanceGreedyDrawMotion,
  drawLandingVisible,
  greedyDrawMotionIndex,
  greedyDrawPlan,
  resolveGreedyDrawStopIndex,
  type GreedyDrawMotion,
} from "@/lib/greedy-draw-focus";

// Match the existing result modal's minimum visible interval.
const MIN_RESULT_MS = 800;

type DrawFocusArgs = {
  roundId?: string;
  isDrawing: boolean;
  awaitingDraw?: boolean;
  resultWindowMs?: number;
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
  awaitingDraw = false,
  resultWindowMs = 0,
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

  // If the socket missed the entire draw, a viewer who saw the same round
  // before reveal can still see a short walk. A new viewer sees the result
  // immediately, with no replay of a round they never watched.
  const watching = awaitingDraw || isDrawing;
  const [walk, setWalk] = useState<{ key: string; delayMs: number | null } | null>(
    watching ? { key, delayMs: null } : null,
  );
  if (watching && walk?.key !== key) setWalk({ key, delayMs: null });
  const pending = walk?.key === key && walk.delayMs === null;
  const finishing =
    !isDrawing &&
    pending &&
    resultWindowMs > MIN_RESULT_MS &&
    optionCount > 0 &&
    (specialSide != null || stopIndex != null);
  const playing = isDrawing || finishing;
  const resultStartedAt = useRef(0);

  // The existing modal timer and the next betting window remain authoritative.
  // Keep at least the modal's existing 800ms minimum even if RAF stops entirely.
  useLayoutEffect(() => {
    if (!finishing) return;
    const start = performance.now();
    resultStartedAt.current = start;
    const timer = window.setTimeout(() => {
      setWalk({ key, delayMs: performance.now() - start });
    }, resultWindowMs - MIN_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [finishing, key, resultWindowMs]);

  // A snapshot correction restarts scheduling, but the current card must
  // stay lit. Clear it only on phase/round changes or unmount.
  useLayoutEffect(() => {
    return () => {
      if (draw.current?.active) setActive(draw.current.active, false);
      draw.current = null;
    };
  }, [key, playing, optionCount]);

  useLayoutEffect(() => {
    if (!playing || !optionCount) return;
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
      const now = performance.now();
      plan.revealInMs = finishing ? 0 : deadline - Date.now();
      // The first light is applied in a layout effect. A slow React commit
      // can use its entire dwell before the browser gets a frame to paint it.
      const previous = state.motion;
      const motion = advanceGreedyDrawMotion(
        previous?.step === 0 && previous.observedAtMs === null
          ? { ...previous, cardSinceMs: now }
          : previous,
        plan,
        now,
      );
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
      if (drawLandingVisible(motion, now)) {
        window.cancelAnimationFrame(frameId);
        if (finishing) setWalk({ key, delayMs: now - resultStartedAt.current });
      }
    };
    if (state.motion) frameId = window.requestAnimationFrame(animate);
    else animate();
    return () => window.cancelAnimationFrame(frameId);
  }, [
    key,
    playing,
    finishing,
    optionCount,
    durationMs,
    stopIndex,
    drawingStartedAt,
    resultRevealAt,
    serverOffsetMs,
    specialSide,
    playSound,
  ]);
  return { board, finishing, delayMs: walk?.key === key ? (walk.delayMs ?? 0) : 0 };
}

type DrawView = {
  snapshot: GreedySnapshot | null;
  serverOffsetMs: number;
  resultModalOpen: boolean;
  resultModalDisplayMs: number;
};

/** Keep both boards, winner badges, result history, sound and popup in sync.
 * The game model continues receiving snapshots and settling bets immediately. */
export function useGreedyDrawPresentation(
  { snapshot, serverOffsetMs, resultModalOpen, resultModalDisplayMs }: DrawView,
  playSound: DrawFocusArgs["playSound"],
) {
  const round = snapshot?.round;
  const options = useMemo(
    () =>
      [...(round?.options ?? snapshot?.active_config?.options ?? [])]
        .filter((option) => option.is_enabled !== false)
        .sort((a, b) => a.display_order - b.display_order),
    [round?.options, snapshot?.active_config?.options],
  );
  const result = round?.result;
  const currentResult =
    result &&
    result.round_id === round.id &&
    ["result_revealed", "settling", "settled"].includes(round.status);
  const { board, finishing, delayMs } = useGreedyDrawFocus({
    roundId: round?.id,
    isDrawing: round?.status === "drawing",
    awaitingDraw:
      !!round && ["betting_open", "betting_locked", "result_ready"].includes(round.status),
    resultWindowMs: currentResult && resultModalOpen ? Math.min(7000, resultModalDisplayMs) : 0,
    durationMs: round?.drawing_duration_ms ?? snapshot?.active_config?.drawing_duration_ms ?? 3000,
    specialSide: (result ? result.special : round?.special)?.side,
    winningOptionIndex: result?.winning_option_index ?? round?.winning_option_index,
    winnerId: result?.winning_option.id,
    options,
    drawingStartedAt: round?.drawing_started_at,
    resultRevealAt: round?.result_reveal_at,
    serverOffsetMs,
    playSound,
  });
  const display = useMemo(() => {
    if (!finishing || !snapshot || !round) return snapshot;
    return {
      ...snapshot,
      round: { ...round, status: "drawing", result: null },
      recent_history: snapshot.recent_history.filter((entry) => entry.id !== round.id),
    };
  }, [snapshot, round, finishing]);
  return {
    drawBoard: board,
    options,
    snapshot: display,
    resultModalOpen: resultModalOpen && !finishing,
    resultModalDisplayMs: Math.max(MIN_RESULT_MS, resultModalDisplayMs - delayMs),
  };
}
