const DRAW_TICK_MS = 160;
const MAX_WHEEL_OPTIONS = 8;
/** Final settle window: the highlight rests on the winner for this long. */
const SETTLE_MS = 180;
/**
 * A client that first sees the draw late (socket events can arrive seconds
 * after the server started it) still walks the whole trajectory from the first
 * card, compressed into the time left, as long as at least this much is left.
 * Jumping straight to where the server clock says the highlight is would show
 * as a skip of several cards.
 */
const MIN_REPLAY_MS = 1_200;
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
/** The highlight speeds up from rest over this long instead of starting flat out. */
const RAMP_UP_MS = 450;
/** Speed at the very first frame, as a share of the top speed. */
const RAMP_UP_FLOOR = 0.3;
/**
 * Speed (cards per second) the braking ends at, so the last cards before the
 * winner still tick over (~0.4 s each) instead of stalling.
 */
const LANDING_CARDS_PER_SEC = 2.4;
/** Allowed overspeed when a late plan change (winner, clock) must be absorbed. */
const CATCH_UP_SPEED_FACTOR = 1.6;
/**
 * Every card stays lit at least this long, even when frames bunch up after a
 * stall (a long frame followed by back-to-back ones).
 */
const MIN_CARD_MS = 60;
/** Longest frame gap taken into account (background tab, GC pause). */
const MAX_FRAME_MS = 100;

export type GreedyDrawPlan = {
  /** Options actually on the wheel (capped at 8). */
  count: number;
  /** Total steps from the first card (step 0 = option 0) to the landing. */
  totalSteps: number;
  /** Step the trajectory says should be visible right now. */
  targetStep: number;
  /** Index shown once the trajectory reaches `totalSteps`. */
  finalIndex: number;
  /** Furthest step the highlight may reach now (totalSteps once the winner is known). */
  goalStep: number;
  /** Server-clock ms left until the highlight must rest on the goal. */
  remainingMs: number;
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
      (Number.isFinite(revealMs)
        ? revealMs - localStartMs >= MIN_REPLAY_MS
        : durationMs - (localStartMs - startedMs) >= MIN_REPLAY_MS)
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

  // Laps fit the window this client actually walks (the whole draw, or what
  // is left of it when the draw arrived late) at the capped speed.
  const lapBasis = Number.isFinite(startedMs)
    ? totalDuration
    : Math.max(DRAW_TICK_MS, durationMs);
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

  const goalStep = finalIndex >= 0 ? totalSteps : Math.max(0, totalSteps - 1);
  const remainingMs = Math.max(0, totalDuration - elapsedMs - SETTLE_MS);

  return { count, totalSteps, targetStep, finalIndex, goalStep, remainingMs };
}

export type GreedyDrawMotion = {
  /** Fractional position along the trajectory; the card shown is floor(pos). */
  pos: number;
  /** Local time of the last frame. */
  atMs: number;
  /** Local time of the first frame of this draw. */
  startedAtMs: number;
  /** Local time the card now shown (floor(pos)) was first shown. */
  cardSinceMs: number;
};

/**
 * One animation frame of the highlight. Speed, not a time table, drives the
 * walk: it ramps up from rest, cruises at no more than MAX_CARDS_PER_SEC, then
 * brakes evenly (speed = 2 * cards left / time left) so it comes to rest on
 * the goal exactly at the reveal. A plan change mid-draw (winner learned,
 * server clock corrected) only nudges the speed; it never makes the highlight
 * sprint or jump. It moves at most one card per frame and never backwards.
 */
export function advanceGreedyDrawMotion(
  previous: GreedyDrawMotion | null,
  plan: GreedyDrawPlan,
  nowMs: number,
): GreedyDrawMotion {
  if (!previous) {
    // Opened well into the draw: start where every other client already is.
    const startPos = plan.targetStep > plan.count * 2 ? plan.targetStep : 0;
    return {
      pos: Math.min(startPos, plan.goalStep),
      atMs: nowMs,
      startedAtMs: nowMs,
      cardSinceMs: nowMs,
    };
  }

  const dt = Math.min(MAX_FRAME_MS, Math.max(0, nowMs - previous.atMs));
  let pos = previous.pos;
  const left = plan.goalStep - pos;

  if (left <= 0) {
    pos = plan.goalStep >= pos ? plan.goalStep : pos;
  } else if (plan.remainingMs <= 0) {
    // Reveal time: rest on the goal now.
    pos = plan.goalStep;
  } else if (plan.targetStep - pos > plan.count * 2) {
    // Woke from a background tab far behind: rejoin the shared trajectory.
    pos = Math.min(plan.targetStep, plan.goalStep);
  } else {
    const sinceStart = nowMs - previous.startedAtMs;
    const ramp = Math.min(1, RAMP_UP_FLOOR + (1 - RAMP_UP_FLOOR) * (sinceStart / RAMP_UP_MS));
    const topSpeed = MAX_CARDS_PER_SEC / 1000; // cards per ms
    // Even braking from the current speed down to the landing speed, arriving
    // on the goal at the reveal: distance = (now + end) / 2 * time left.
    const landingSpeed = LANDING_CARDS_PER_SEC / 1000;
    const brakingSpeed = Math.max(
      landingSpeed,
      (2 * left) / plan.remainingMs - landingSpeed,
    );
    // Behind a plan that top speed can no longer cover (winner learned late):
    // allow a modest overspeed so it still lands, instead of a jump at the end.
    const behind = left > topSpeed * plan.remainingMs * 0.85;
    const speed = behind
      ? Math.min(brakingSpeed, CATCH_UP_SPEED_FACTOR * topSpeed)
      : Math.min(brakingSpeed, topSpeed * ramp);
    const move = Math.min(1, speed * dt);
    pos = Math.min(plan.goalStep, pos + move);
    if (
      Math.floor(pos) > Math.floor(previous.pos) &&
      nowMs - previous.cardSinceMs < MIN_CARD_MS
    ) {
      // Too soon to leave this card: wait at its edge for the next frame.
      pos = Math.floor(previous.pos) + 0.999;
    }
  }

  const cardSinceMs =
    Math.floor(pos) === Math.floor(previous.pos) ? previous.cardSinceMs : nowMs;
  return { pos, atMs: nowMs, startedAtMs: previous.startedAtMs, cardSinceMs };
}

/** Card step shown for a motion position. */
export function greedyDrawMotionStep(motion: GreedyDrawMotion, plan: GreedyDrawPlan): number {
  // Resting within a hair of the goal counts as landed (float rounding).
  if (plan.goalStep - motion.pos < 1e-6) return plan.goalStep;
  return Math.floor(motion.pos);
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
