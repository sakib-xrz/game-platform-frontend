const DRAW_TICK_MS = 160;
const MAX_WHEEL_OPTIONS = 8;
/** Final settle window: the highlight rests on the winner for this long. */
const SETTLE_MS = 180;
/**
 * A client that first sees the draw within this long after the server started
 * it (socket / snapshot latency) replays the whole trajectory from step 0 over
 * the remaining time, so no card is skipped at the start. A client joining
 * later (page opened mid-draw) follows the shared server clock instead.
 */
const LATE_JOIN_MS = 1_500;
/** Ease-out power: higher = faster start, longer slow crawl at the end. */
const EASE_POWER = 2.0;
/** Roughly one lap of the wheel per this many ms of draw time. */
const MS_PER_LAP = 900;

export type GreedyDrawPlan = {
  /** Options actually on the wheel (capped at 8). */
  count: number;
  /** Total steps from the first card (step 0 = option 0) to the landing. */
  totalSteps: number;
  /** Step the trajectory says should be visible right now. */
  targetStep: number;
  /** Index shown once the trajectory reaches `totalSteps`. */
  finalIndex: number;
};

type DrawTimingArgs = {
  optionCount: number;
  durationMs: number;
  drawingMs: number;
  stopIndex: number | null | undefined;
  drawingStartedAt?: string | null;
  resultRevealAt?: string | null;
  serverOffsetMs?: number;
  /**
   * Server-clock time when this client first saw the drawing phase. When it is
   * close to `drawingStartedAt`, the trajectory starts from here instead.
   */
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
    typeof stopIndex === "number" &&
    Number.isFinite(stopIndex) &&
    stopIndex >= 0
      ? Math.floor(stopIndex) % count
      : null;

  const now = Date.now() + (serverOffsetMs ?? 0);
  const startedMs = drawingStartedAt
    ? new Date(drawingStartedAt).getTime()
    : Number.NaN;
  const revealMs = resultRevealAt
    ? new Date(resultRevealAt).getTime()
    : Number.NaN;

  let totalDuration = Math.max(DRAW_TICK_MS, durationMs);
  let elapsedMs = 0;

  if (Number.isFinite(startedMs)) {
    let effectiveStart = startedMs;
    if (
      typeof localStartMs === "number" &&
      Number.isFinite(localStartMs) &&
      localStartMs > startedMs &&
      localStartMs - startedMs <= LATE_JOIN_MS &&
      (!Number.isFinite(revealMs) || revealMs - localStartMs > SETTLE_MS * 2)
    ) {
      effectiveStart = localStartMs;
    }
    elapsedMs = Math.max(0, now - effectiveStart);
    if (Number.isFinite(revealMs) && revealMs > effectiveStart) {
      totalDuration = Math.max(DRAW_TICK_MS, revealMs - effectiveStart);
    } else if (effectiveStart !== startedMs) {
      totalDuration = Math.max(
        DRAW_TICK_MS,
        durationMs - (effectiveStart - startedMs),
      );
    }
  } else {
    elapsedMs = Math.max(0, totalDuration - Math.max(0, drawingMs));
  }

  // Laps use the configured duration (not the shortened local window) so
  // every client walks the same number of cards.
  const lapBasis = Number.isFinite(startedMs) && Number.isFinite(revealMs) && revealMs > startedMs
    ? revealMs - startedMs
    : Math.max(DRAW_TICK_MS, durationMs);
  const laps = Math.max(2, Math.floor(lapBasis / MS_PER_LAP));

  let totalSteps: number;
  let finalIndex: number;
  if (specialSide) {
    totalSteps = laps * count + count;
    finalIndex = count + (specialSide === "right" ? 1 : 0);
  } else {
    // Unknown winner: walk the laps; the stop offset is added once known, and
    // the stepping hook never moves backwards.
    totalSteps = laps * count + (normalizedStop ?? 0);
    finalIndex = normalizedStop ?? -1;
  }

  const progress = Math.min(1, Math.max(0, elapsedMs / totalDuration));
  const finished =
    progress >= 1 || totalDuration - elapsedMs < SETTLE_MS;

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

  return { count, totalSteps, targetStep, finalIndex };
}

/** Index highlighted at a given trajectory step. */
export function greedyDrawStepIndex(step: number, plan: GreedyDrawPlan): number {
  if (step >= plan.totalSteps && plan.finalIndex >= 0) return plan.finalIndex;
  return ((step % plan.count) + plan.count) % plan.count;
}

/**
 * Next visible step: walks one card at a time toward the target so a slow
 * frame never skips a card. A client far behind (opened mid-draw, tab woke
 * from background) jumps straight to the target instead of a long catch-up.
 */
export function advanceGreedyDrawStep(
  displayedStep: number,
  plan: GreedyDrawPlan,
): number {
  const target = plan.targetStep;
  if (displayedStep < 0) {
    return target > plan.count * 2 ? target : 0;
  }
  if (target <= displayedStep) return displayedStep;
  if (target - displayedStep > plan.count * 2) return target;
  if (target >= plan.totalSteps && plan.finalIndex >= 0) {
    // Reveal time reached: land now even if a step or two behind.
    return target - displayedStep <= 2 ? target : displayedStep + 1;
  }
  return displayedStep + 1;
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
