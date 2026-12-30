import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  advanceGreedyDrawMotion,
  advanceGreedyDrawStep,
  greedyDrawMotionStep,
  type GreedyDrawMotion,
  greedyDrawFocusIndex,
  greedyDrawPlan,
  greedyDrawStepIndex,
  resolveGreedyDrawStopIndex,
} from "@/lib/greedy-draw-focus";

const STARTED = "2026-11-17T12:00:00.000Z";
const startedMs = Date.parse(STARTED);

function revealAt(durationMs: number): string {
  return new Date(startedMs + durationMs).toISOString();
}

function focusAt(args: {
  elapsedMs: number;
  durationMs: number;
  stopIndex: number | null;
  optionCount?: number;
  serverOffsetMs?: number;
  drawingMs?: number;
  useTimestamps?: boolean;
}): number {
  const {
    elapsedMs,
    durationMs,
    stopIndex,
    optionCount = 8,
    serverOffsetMs = 0,
    drawingMs,
    useTimestamps = true,
  } = args;

  vi.setSystemTime(startedMs + elapsedMs - serverOffsetMs);

  return greedyDrawFocusIndex({
    isDrawing: true,
    optionCount,
    durationMs,
    drawingMs:
      drawingMs ??
      Math.max(0, durationMs - elapsedMs),
    stopIndex,
    drawingStartedAt: useTimestamps ? STARTED : null,
    resultRevealAt: useTimestamps ? revealAt(durationMs) : null,
    serverOffsetMs,
  });
}

function circularDelta(from: number, to: number, count: number): number {
  return (to - from + count) % count;
}

describe("greedyDrawFocusIndex", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(startedMs);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns -1 when not drawing or when optionCount is invalid", () => {
    expect(
      greedyDrawFocusIndex({
        isDrawing: false,
        optionCount: 8,
        durationMs: 3000,
        drawingMs: 1000,
        stopIndex: 3,
        drawingStartedAt: STARTED,
        resultRevealAt: revealAt(3000),
      }),
    ).toBe(-1);

    expect(
      greedyDrawFocusIndex({
        isDrawing: true,
        optionCount: 0,
        durationMs: 3000,
        drawingMs: 1000,
        stopIndex: 3,
      }),
    ).toBe(-1);
  });

  it("lands exactly on every stop index across draw durations", () => {
    const durations = [160, 900, 1800, 3000, 7500, 15_000, 30_000];
    for (const durationMs of durations) {
      for (let stopIndex = 0; stopIndex < 8; stopIndex += 1) {
        const landed = focusAt({
          elapsedMs: durationMs,
          durationMs,
          stopIndex,
        });
        expect(landed, `duration=${durationMs} stop=${stopIndex}`).toBe(
          stopIndex,
        );

        const settleEarly = focusAt({
          elapsedMs: durationMs - 100,
          durationMs,
          stopIndex,
        });
        expect(
          settleEarly,
          `early-settle duration=${durationMs} stop=${stopIndex}`,
        ).toBe(stopIndex);
      }
    }
  });

  it("advances at most one card per step and never reverses while decelerating", () => {
    const durationMs = 3000;
    const stopIndex = 5;
    const count = 8;
    let previous = focusAt({ elapsedMs: 0, durationMs, stopIndex });
    const changeTimes: number[] = [];

    for (let elapsedMs = 1; elapsedMs <= durationMs; elapsedMs += 1) {
      const current = focusAt({ elapsedMs, durationMs, stopIndex });
      if (current !== previous) {
        const delta = circularDelta(previous, current, count);
        expect(delta).toBe(1);
        changeTimes.push(elapsedMs);
        previous = current;
      }
    }

    expect(previous).toBe(stopIndex);
    expect(changeTimes.length).toBeGreaterThan(8);

    for (let i = 2; i < changeTimes.length; i += 1) {
      const prevInterval = changeTimes[i - 1]! - changeTimes[i - 2]!;
      const interval = changeTimes[i]! - changeTimes[i - 1]!;
      expect(interval).toBeGreaterThanOrEqual(prevInterval - 1);
    }
  });

  it("holds on the winner through the final settle window and beyond reveal", () => {
    const durationMs = 3000;
    const stopIndex = 2;
    expect(focusAt({ elapsedMs: durationMs - 50, durationMs, stopIndex })).toBe(
      2,
    );
    expect(focusAt({ elapsedMs: durationMs, durationMs, stopIndex })).toBe(2);
    expect(focusAt({ elapsedMs: durationMs + 500, durationMs, stopIndex })).toBe(
      2,
    );
  });

  it("keeps walking the wheel in order while the winner is unknown", () => {
    expect(focusAt({ elapsedMs: 0, durationMs: 3000, stopIndex: null })).toBe(
      0,
    );
    const seen: number[] = [];
    for (let ms = 0; ms <= 2500; ms += 10) {
      const index = focusAt({ elapsedMs: ms, durationMs: 3000, stopIndex: null });
      if (seen[seen.length - 1] !== index) seen.push(index);
    }
    for (let i = 1; i < seen.length; i += 1) {
      expect((seen[i] - seen[i - 1] + 8) % 8).toBe(1);
    }
  });

  it("respects serverOffsetMs and the missing-timestamp path", () => {
    const durationMs = 3000;
    const stopIndex = 4;

    const withOffset = focusAt({
      elapsedMs: durationMs,
      durationMs,
      stopIndex,
      serverOffsetMs: 250,
    });
    expect(withOffset).toBe(stopIndex);

    vi.setSystemTime(startedMs + 2500);
    const withoutTimestamps = greedyDrawFocusIndex({
      isDrawing: true,
      optionCount: 8,
      durationMs,
      drawingMs: 500,
      stopIndex,
      drawingStartedAt: null,
      resultRevealAt: null,
      serverOffsetMs: 0,
    });
    expect(withoutTimestamps).toBeTypeOf("number");
    expect(withoutTimestamps).toBeGreaterThanOrEqual(0);
    expect(withoutTimestamps).toBeLessThan(8);

    const settledWithoutTimestamps = greedyDrawFocusIndex({
      isDrawing: true,
      optionCount: 8,
      durationMs,
      drawingMs: 0,
      stopIndex,
      drawingStartedAt: null,
      resultRevealAt: null,
    });
    expect(settledWithoutTimestamps).toBe(stopIndex);
  });
});

describe("resolveGreedyDrawStopIndex", () => {
  const options = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  it("prefers winner id, then winning option index, else null", () => {
    expect(
      resolveGreedyDrawStopIndex({
        winningOptionIndex: 1,
        winnerId: "c",
        options,
      }),
    ).toBe(2);

    expect(
      resolveGreedyDrawStopIndex({
        winningOptionIndex: 1,
        winnerId: null,
        options,
      }),
    ).toBe(1);

    expect(
      resolveGreedyDrawStopIndex({
        winningOptionIndex: 9,
        winnerId: null,
        options,
      }),
    ).toBe(1);

    expect(
      resolveGreedyDrawStopIndex({
        winningOptionIndex: null,
        winnerId: "missing",
        options,
      }),
    ).toBeNull();

    expect(
      resolveGreedyDrawStopIndex({
        winningOptionIndex: null,
        winnerId: null,
        options,
      }),
    ).toBeNull();
  });
});

describe("late arrival and frame stepping", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("replays from the first card when the draw arrives a little late", () => {
    const durationMs = 10_000;
    const latency = 400;
    const localStartMs = startedMs + latency;
    vi.setSystemTime(localStartMs);
    const plan = greedyDrawPlan({
      optionCount: 8,
      durationMs,
      drawingMs: durationMs - latency,
      stopIndex: 5,
      drawingStartedAt: STARTED,
      resultRevealAt: revealAt(durationMs),
      localStartMs,
    });
    expect(plan?.targetStep).toBe(0);

    vi.setSystemTime(startedMs + durationMs);
    const landed = greedyDrawFocusIndex({
      isDrawing: true,
      optionCount: 8,
      durationMs,
      drawingMs: 0,
      stopIndex: 5,
      drawingStartedAt: STARTED,
      resultRevealAt: revealAt(durationMs),
      localStartMs,
    });
    expect(landed).toBe(5);
  });

  it("replays from the first card even when the draw arrives seconds late", () => {
    const durationMs = 10_000;
    const localStartMs = startedMs + 5_000;
    vi.setSystemTime(localStartMs);
    const plan = greedyDrawPlan({
      optionCount: 8,
      durationMs,
      drawingMs: 5_000,
      stopIndex: 5,
      drawingStartedAt: STARTED,
      resultRevealAt: revealAt(durationMs),
      localStartMs,
    });
    expect(plan!.targetStep).toBe(0);
  });

  it("follows the server clock when too little of the draw is left to replay", () => {
    const durationMs = 10_000;
    const localStartMs = startedMs + 9_200;
    vi.setSystemTime(localStartMs);
    const plan = greedyDrawPlan({
      optionCount: 8,
      durationMs,
      drawingMs: 800,
      stopIndex: 5,
      drawingStartedAt: STARTED,
      resultRevealAt: revealAt(durationMs),
      localStartMs,
    });
    expect(plan!.targetStep).toBeGreaterThan(16);
    expect(advanceGreedyDrawStep(-1, plan!)).toBe(plan!.targetStep);
  });

  it("never skips a card even when frames are slow, and lands on the winner", () => {
    const durationMs = 15_000;
    const stopIndex = 3;
    let step = -1;
    let previous = -1;
    // 40 ms frames (25 fps) with a 300 ms network delay before the first frame.
    for (let ms = 300; ms <= durationMs + 40; ms += 40) {
      vi.setSystemTime(startedMs + ms);
      const plan = greedyDrawPlan({
        optionCount: 8,
        durationMs,
        drawingMs: Math.max(0, durationMs - ms),
        stopIndex,
        drawingStartedAt: STARTED,
        resultRevealAt: revealAt(durationMs),
        localStartMs: startedMs + 300,
      })!;
      step = advanceGreedyDrawStep(step, plan);
      const index = greedyDrawStepIndex(step, plan);
      if (previous >= 0 && index !== previous) {
        expect((index - previous + 8) % 8).toBe(1);
      }
      if (previous < 0) expect(index).toBe(0);
      previous = index;
    }
    expect(previous).toBe(stopIndex);
  });
});

type SimOptions = {
  durationMs: number;
  optionCount?: number;
  frameMs?: number;
  latencyMs?: number;
  stopIndex: number | null;
  /** Server ms at which the winner becomes known (default: from the start). */
  stopKnownAtMs?: number;
  /** Server-offset jumps: at server ms `at`, the client's offset becomes `offset`. */
  offsetChanges?: Array<{ at: number; offset: number }>;
};

function simulateDraw({
  durationMs,
  optionCount = 8,
  frameMs = 1000 / 60,
  latencyMs = 300,
  stopIndex,
  stopKnownAtMs = 0,
  offsetChanges = [],
}: SimOptions) {
  const changes: Array<{ ms: number; index: number }> = [];
  let motion: GreedyDrawMotion | null = null;
  let last = -1;
  const localStartMs = startedMs + latencyMs;
  for (let ms = latencyMs; ms <= durationMs + 200; ms += frameMs) {
    // Real server time is startedMs + ms; the client's clock estimate may be off.
    const offset = offsetChanges.filter((change) => change.at <= ms).at(-1)?.offset ?? 0;
    vi.setSystemTime(startedMs + ms - offset);
    const plan = greedyDrawPlan({
      optionCount,
      durationMs,
      drawingMs: Math.max(0, durationMs - ms),
      stopIndex: ms >= stopKnownAtMs ? stopIndex : null,
      drawingStartedAt: STARTED,
      resultRevealAt: revealAt(durationMs),
      serverOffsetMs: offset,
      localStartMs,
    })!;
    motion = advanceGreedyDrawMotion(motion, plan, ms);
    const index = greedyDrawStepIndex(greedyDrawMotionStep(motion, plan), plan);
    if (index !== last) {
      changes.push({ ms, index });
      last = index;
    }
  }
  return changes;
}

function expectWalk(changes: Array<{ ms: number; index: number }>, count: number) {
  expect(changes[0].index).toBe(0);
  for (let i = 1; i < changes.length; i += 1) {
    expect(circularDelta(changes[i - 1].index, changes[i].index, count)).toBe(1);
  }
}

function fastestDwellMs(changes: Array<{ ms: number }>) {
  let fastest = Infinity;
  for (let i = 1; i < changes.length - 1; i += 1) {
    fastest = Math.min(fastest, changes[i + 1].ms - changes[i].ms);
  }
  return fastest;
}

describe("speed-based draw motion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("walks every card in order, never faster than 12 cards/s, and rests on the winner at the reveal", () => {
    for (const durationMs of [3_000, 5_000, 10_000, 15_000]) {
      for (const stopIndex of [0, 3, 7]) {
        const changes = simulateDraw({ durationMs, stopIndex });
        expectWalk(changes, 8);
        const landed = changes.at(-1)!;
        expect(landed.index).toBe(stopIndex);
        expect(landed.ms).toBeGreaterThan(durationMs - 1_200);
        expect(landed.ms).toBeLessThanOrEqual(durationMs);
        // 83 ms per card at top speed, minus one 60 fps frame of quantisation.
        expect(fastestDwellMs(changes)).toBeGreaterThanOrEqual(1000 / 12 - 17);
      }
    }
  });

  it("starts gently instead of flat out", () => {
    const changes = simulateDraw({ durationMs: 10_000, stopIndex: 4 });
    const firstDwell = changes[1].ms - changes[0].ms;
    expect(firstDwell).toBeGreaterThan(150);
  });

  it("slows down steadily: each late card stays lit at least as long as the one before", () => {
    const changes = simulateDraw({ durationMs: 10_000, stopIndex: 6 });
    const dwell = changes.slice(1).map((change, i) => change.ms - changes[i].ms);
    const tail = dwell.slice(-12);
    for (let i = 1; i < tail.length; i += 1) {
      expect(tail[i]).toBeGreaterThanOrEqual(tail[i - 1] - 17);
    }
  });

  it("absorbs a winner learned mid-draw without skipping or sprinting", () => {
    const changes = simulateDraw({ durationMs: 10_000, stopIndex: 7, stopKnownAtMs: 4_000 });
    expectWalk(changes, 8);
    expect(changes.at(-1)!.index).toBe(7);
    expect(fastestDwellMs(changes)).toBeGreaterThanOrEqual(1000 / (12 * 1.6) - 17);
  });

  it("absorbs a server clock correction without skipping", () => {
    const changes = simulateDraw({
      durationMs: 10_000,
      stopIndex: 2,
      offsetChanges: [{ at: 3_000, offset: 400 }, { at: 6_000, offset: -250 }],
    });
    expectWalk(changes, 8);
    expect(changes.at(-1)!.index).toBe(2);
    expect(fastestDwellMs(changes)).toBeGreaterThanOrEqual(1000 / 12 - 17);
  });

  it("never skips at 25 fps and lands on the winner", () => {
    const changes = simulateDraw({ durationMs: 10_000, stopIndex: 5, frameMs: 40 });
    expectWalk(changes, 8);
    expect(changes.at(-1)!.index).toBe(5);
  });

  it("works for other wheel sizes", () => {
    for (const optionCount of [4, 6, 7]) {
      const changes = simulateDraw({ durationMs: 10_000, stopIndex: 2, optionCount });
      expectWalk(changes, optionCount);
      expect(changes.at(-1)!.index).toBe(2);
    }
  });

  it("keeps every card lit at least 60 ms when frames bunch up after a stall", () => {
    const durationMs = 10_000;
    let motion: GreedyDrawMotion | null = null;
    const shown: Array<{ ms: number; index: number }> = [];
    // Frames: a 400 ms stall every second, followed by 1 ms back-to-back frames.
    const frames: number[] = [];
    for (let ms = 300; ms <= durationMs; ) {
      frames.push(ms);
      ms += ms % 1000 < 20 ? 400 : (frames.length % 2 ? 1 : 16);
    }
    for (const ms of frames) {
      vi.setSystemTime(startedMs + ms);
      const plan = greedyDrawPlan({
        optionCount: 8, durationMs, drawingMs: durationMs - ms, stopIndex: 2,
        drawingStartedAt: STARTED, resultRevealAt: revealAt(durationMs), localStartMs: startedMs + 300,
      })!;
      motion = advanceGreedyDrawMotion(motion, plan, ms);
      const index = greedyDrawStepIndex(greedyDrawMotionStep(motion, plan), plan);
      if (shown.at(-1)?.index !== index) shown.push({ ms, index });
    }
    expectWalk(shown, 8);
    for (let i = 1; i < shown.length - 1; i += 1) {
      expect(shown[i + 1].ms - shown[i].ms).toBeGreaterThanOrEqual(60);
    }
  });

  it("starts from the first card and lands on time when the draw event is 1-7 s late", () => {
    for (const latencyMs of [1_000, 3_000, 5_000, 7_000]) {
      const changes = simulateDraw({ durationMs: 10_000, stopIndex: 6, latencyMs });
      expectWalk(changes, 8);
      expect(changes.at(-1)!.index).toBe(6);
      expect(changes.at(-1)!.ms).toBeLessThanOrEqual(10_000);
      expect(fastestDwellMs(changes)).toBeGreaterThanOrEqual(1000 / 12 - 17);
    }
  });
});
