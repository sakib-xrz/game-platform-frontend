const DRAW_TICK_MS = 160;
const MAX_WHEEL_OPTIONS = 8;
/** Final settle window: the highlight rests on the winner for this long. */
const SETTLE_MS = 180;
/** Ease-out power: higher = faster start, longer slow crawl at the end. */
const EASE_POWER = 2.0;
/**
 * Top highlight speed in cards per second. Every card stays lit for at least
 * 1000 / 12 ≈ 83 ms, long enough to be seen; faster than this the eye loses
 * cards and the walk looks like it jumps.
 */
const MAX_CARDS_PER_SEC = 12;
/** Share of the top-speed distance a draw covers (cruise, then even braking). */
const DISTANCE_FILL = 0.62;
// A late frame never earns credit toward the next card.
const MIN_DWELL_MS = 1000 / MAX_CARDS_PER_SEC;
const MIN_VISIBLE_MS = 60;

export type GreedyDrawPlan = {
  /** Options actually on the wheel (capped at 8). */
  count: number;
  /** Total steps from the first card (step 0 = option 0) to the landing. */
  totalSteps: number;
  /** Step the trajectory says should be visible right now. */
  targetStep: number;
  /** Index shown once the trajectory reaches `totalSteps`. */
  finalIndex: number;
  /** Signed time until reveal. The last SETTLE_MS are normally held in reserve. */
  revealInMs: number;
};

type DrawTimingArgs = {
  optionCount: number;
  durationMs: number;
  drawingMs: number;
  stopIndex: number | null | undefined;
  drawingStartedAt?: string | null;
  resultRevealAt?: string | null;
  serverOffsetMs?: number;
  /** Server time when this client first saw the drawing phase. */
  localStartMs?: number | null;
  /**
   * Special round: after the laps the highlight leaves the options and lands
   * on a corner label, returned as index count (left) or count + 1 (right).
   */
  specialSide?: "left" | "right" | null;
};

/**
 * The full draw trajectory: always starts at option 0 and walks the wheel in
 * order (0 -> 1 -> ... -> count - 1 -> 0) with an ease-out deceleration that
 * lands exactly on the winner (or a special corner) at the reveal time.
 * Lap count scales with the configured draw duration, so changing the draw
 * time in admin needs no UI change.
 */
export function greedyDrawPlan({
  optionCount,
  durationMs,
  drawingMs,
  stopIndex,
  drawingStartedAt,
  resultRevealAt,
  serverOffsetMs,
  localStartMs,
  specialSide,
}: DrawTimingArgs): GreedyDrawPlan | null {
  if (optionCount <= 0) return null;
  const count = Math.min(optionCount, MAX_WHEEL_OPTIONS);

  const normalizedStop =
    typeof stopIndex === "number" && Number.isFinite(stopIndex) && stopIndex >= 0
      ? Math.floor(stopIndex) % count
      : null;

  const now = Date.now() + (serverOffsetMs ?? 0);
  const startedMs = drawingStartedAt ? new Date(drawingStartedAt).getTime() : Number.NaN;
  const revealMs = resultRevealAt ? new Date(resultRevealAt).getTime() : Number.NaN;

  let totalDuration = Math.max(DRAW_TICK_MS, durationMs);
  let elapsedMs = 0;

  if (Number.isFinite(startedMs)) {
    const effectiveStart = Math.max(startedMs, localStartMs ?? startedMs);
    elapsedMs = Math.max(0, now - effectiveStart);
    if (Number.isFinite(revealMs) && revealMs > effectiveStart) {
      totalDuration = Math.max(DRAW_TICK_MS, revealMs - effectiveStart);
    } else if (effectiveStart !== startedMs) {
      totalDuration = Math.max(DRAW_TICK_MS, durationMs - (effectiveStart - startedMs));
    }
  } else {
    elapsedMs = Math.max(0, totalDuration - Math.max(0, drawingMs));
  }

  // Laps fit the window this client actually walks (the whole draw, or what
  // is left of it when the draw arrived late) at the capped speed.
  const lapBasis = Number.isFinite(startedMs) ? totalDuration : Math.max(DRAW_TICK_MS, durationMs);
  const reachableCards =
    (DISTANCE_FILL * MAX_CARDS_PER_SEC * Math.max(0, lapBasis - SETTLE_MS)) / 1000;
  const laps = Math.max(0, Math.floor(reachableCards / count) - 1);

  let totalSteps: number;
  let finalIndex: number;
  if (specialSide) {
    totalSteps = laps * count + count;
    finalIndex = count + (specialSide === "right" ? 1 : 0);
  } else {
    // Unknown winner: walk the laps; the stop offset is added once known, and
    // the stepping hook never moves backwards.
    totalSteps = laps * count + (normalizedStop ?? 0);
    // Even a short replay can fit one lap when the stop is near the start.
    if (laps === 0 && totalSteps + count <= reachableCards) totalSteps += count;
    finalIndex = normalizedStop ?? -1;
  }

  const progress = Math.min(1, Math.max(0, elapsedMs / totalDuration));
  const finished = progress >= 1 || totalDuration - elapsedMs < SETTLE_MS;

  let targetStep: number;
  if (finished && finalIndex >= 0) {
    targetStep = totalSteps;
  } else {
    const eased = 1 - Math.pow(1 - progress, EASE_POWER);
    targetStep = Math.min(
      finalIndex >= 0 ? totalSteps : totalSteps - 1,
      Math.floor(eased * (totalSteps + 0.999)),
    );
  }

  const revealInMs = Number.isFinite(revealMs) ? revealMs - now : totalDuration - elapsedMs;
  return { count, totalSteps, targetStep, finalIndex, revealInMs };
}

export type GreedyDrawMotion = {
  /** Number of adjacent moves actually shown. Only ever increases by one. */
  step: number;
  /** Absolute step at which to stop. Whole laps may be removed as FPS drops. */
  goal: number;
  finalIndex: number;
  atMs: number;
  cardSinceMs: number;
  frameMs: number;
  lastGapMs: number;
  peakMs: number;
  /** First frame following the DOM change, after a chance to paint. */
  observedAtMs: number | null;
};

// Sum of the first n squares, used to normalize the ramp and braking weights.
function squares(n: number) {
  return (n * (n + 1) * (2 * n + 1)) / 6;
}

/** Divide the remaining budget between cards, with longer holds at both ends. */
function dwellMs(step: number, left: number, budget: number, frameMs: number) {
  const ramp = Math.max(0, 4 - step);
  const brake = Math.min(14, left);
  const weight = 1 + 1.4 * (ramp / 4) ** 2 + 2.5 * (Math.max(0, 15 - left) / 14) ** 2;
  const total =
    left +
    (1.4 * (squares(ramp) - squares(Math.max(0, ramp - left)))) / 16 +
    (2.5 * (squares(14) - squares(14 - brake))) / 196;
  // A move can only occur at a display frame. Allow half a frame of rounding
  // for each future card, then recompute from actual elapsed time on every move.
  return Math.max(MIN_DWELL_MS, ((budget - ((left - 1) * frameMs) / 2) * weight) / total);
}

/**
 * Never seek by wall time, including after a stall or a clock correction.
 * The clock controls how many more laps fit, never which card is visible.
 */
export function advanceGreedyDrawMotion(
  previous: GreedyDrawMotion | null,
  plan: GreedyDrawPlan,
  nowMs: number,
): GreedyDrawMotion {
  const { count, finalIndex, revealInMs } = plan;
  if (!previous) {
    return {
      step: 0,
      goal: plan.totalSteps,
      finalIndex,
      atMs: nowMs,
      cardSinceMs: nowMs,
      frameMs: 1000 / 60,
      lastGapMs: 0,
      peakMs: 0,
      observedAtMs: null,
    };
  }

  if (previous.step === previous.goal && previous.finalIndex === finalIndex && finalIndex >= 0) {
    return previous.observedAtMs === null ? { ...previous, observedAtMs: nowMs } : previous;
  }
  const { step, cardSinceMs } = previous;
  const elapsed = nowMs - cardSinceMs;
  const gap = Math.max(0, nowMs - previous.atMs);
  // Smooth bursty frame times. A background suspension is not a new frame rate.
  const sample = Math.min(300, gap);
  // A single slow first paint (image decoding, layout) need not cost an
  // entire lap. Two slow frames in a row indicate sustained pressure.
  const frameMs = previous.frameMs * 0.85 + sample * 0.15;
  const sustained = Math.min(previous.lastGapMs, sample);
  const peakMs = Math.max(previous.peakMs, Math.min(500, gap));
  const observedAtMs = previous.observedAtMs ?? nowMs;
  let goal = previous.goal;
  if (finalIndex !== previous.finalIndex) {
    // A new winner changes only the unplayed suffix, including special corners.
    goal = Math.floor(goal / count) * count + (finalIndex < 0 ? 0 : Math.min(count, finalIndex));
    if (goal < step || (finalIndex >= count && goal === step)) goal += count;
  }

  // Hold back two unusually slow frames plus one typical frame. Cap the
  // reserve so one suspension cannot consume the rest of the draw.
  const reserve = Math.max(SETTLE_MS, Math.min(1000, peakMs * 2 + frameMs));
  const budget = revealInMs - reserve + elapsed;
  const cadence = Math.max(sustained, frameMs, Math.min(peakMs, frameMs * 2));
  const preferred = Math.max(MIN_DWELL_MS + 0.65 * frameMs, 2 * frameMs, 1.35 * sustained);
  if (finalIndex < 0) {
    // Never manufacture a stop while waiting for the server.
    goal = Math.max(goal, step + count);
  } else if (revealInMs <= 0) {
    // Finish by the shortest forward path, even after a multi-second stall.
    // Special labels are reached only by stepping off the last option.
    const current = step % count;
    goal = step + (finalIndex >= count ? count - current : (finalIndex - current + count) % count);
  } else {
    // Keep the same destination modulo count, and reserve a final step to
    // leave the wheel for a special label. Never remove a lap already started.
    // Keep an extra lap if dropping it would strand us on one card for
    // seconds and one frame per card can still cover the distance.
    // A consistent cadence can use the extra jitter reserve if necessary.
    const available = sustained >= peakMs * 0.9 ? revealInMs - SETTLE_MS + elapsed : budget;
    const canFinish = available >= (goal - step) * Math.max(MIN_DWELL_MS, cadence);
    const minimum =
      step +
      Math.max(
        finalIndex >= count ? 1 : 0,
        canFinish ? Math.ceil(budget / Math.max(450, 2.5 * frameMs)) : 0,
      );
    const spareLaps = Math.floor((goal - minimum) / count);
    const excess = goal - step - Math.max(0, budget / preferred);
    goal -= Math.max(0, Math.min(spareLaps, Math.ceil(excess / count))) * count;
  }

  const left = goal - step;
  const next = {
    ...previous,
    goal,
    finalIndex,
    atMs: nowMs,
    frameMs,
    lastGapMs: sample,
    peakMs,
    observedAtMs,
  };
  // At reveal all spare laps have been removed. A delayed display still
  // owes each remaining card a real frame, even if the result has arrived.
  if (left <= 0 || elapsed < MIN_DWELL_MS) return next;
  if (revealInMs <= 0 && finalIndex < 0) return next;
  // Prefer two rendering opportunities per card. Release the extra frame
  // when the last lap needs it, without ever shortening the hard dwell.
  const urgent = revealInMs <= reserve + (left - 1) * Math.max(cadence, MIN_DWELL_MS);
  // A long task can span the first paint. Keep the light on for 60ms
  // after that paint opportunity as well. Only a sustained low frame rate
  // on the last lap may need every available frame to reach the winner.
  const scarceFrames =
    urgent && gap <= 2 * Math.max(frameMs, sustained) && gap >= MIN_VISIBLE_MS / 2;
  if (!scarceFrames && nowMs - observedAtMs < MIN_VISIBLE_MS) return next;
  if (!urgent && elapsed < dwellMs(step, left, budget, frameMs)) return next;
  return { ...next, step: step + 1, cardSinceMs: nowMs, observedAtMs: null };
}

/** The winner must get a paint and a visible hold before the sheet covers it. */
export function drawLandingVisible(motion: GreedyDrawMotion, nowMs: number): boolean {
  return (
    motion.finalIndex >= 0 &&
    motion.step === motion.goal &&
    motion.observedAtMs !== null &&
    nowMs - motion.observedAtMs >= MIN_VISIBLE_MS &&
    nowMs - motion.cardSinceMs >= 120
  );
}

/** A pruned lap still ends at the same option or special corner. */
export function greedyDrawMotionIndex(motion: GreedyDrawMotion, plan: GreedyDrawPlan): number {
  if (motion.step === motion.goal && plan.finalIndex >= 0) return plan.finalIndex;
  return motion.step % plan.count;
}

/** Index highlighted at a given trajectory step. */
export function greedyDrawStepIndex(step: number, plan: GreedyDrawPlan): number {
  if (step >= plan.totalSteps && plan.finalIndex >= 0) return plan.finalIndex;
  return ((step % plan.count) + plan.count) % plan.count;
}

/**
 * Pure (stateless) highlight index at this moment. The UI uses the stepping
 * hook; this is kept for tests and server-clock checks.
 */
export function greedyDrawFocusIndex({
  isDrawing,
  ...args
}: DrawTimingArgs & { isDrawing: boolean }): number {
  if (!isDrawing) return -1;
  const plan = greedyDrawPlan(args);
  if (!plan) return -1;
  return greedyDrawStepIndex(plan.targetStep, plan);
}

/** Prefer the revealed winner's option id; fall back to the server stop index. */
export function resolveGreedyDrawStopIndex({
  winningOptionIndex,
  winnerId,
  options,
}: {
  winningOptionIndex?: number | null;
  winnerId?: string | null;
  options: Array<{ id: string }>;
}): number | null {
  if (winnerId && options.length) {
    const index = options.findIndex((option) => option.id === winnerId);
    if (index >= 0) return index;
  }
  if (
    typeof winningOptionIndex === "number" &&
    Number.isFinite(winningOptionIndex) &&
    winningOptionIndex >= 0
  ) {
    const idx = Math.floor(winningOptionIndex);
    return options.length > 0 ? idx % options.length : idx;
  }
  return null;
}

export const GREEDY_DRAW_TICK_MS = DRAW_TICK_MS;
