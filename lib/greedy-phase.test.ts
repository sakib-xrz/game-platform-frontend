import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import {
  applyRoundDrawingEvent,
  applyRoundLockedEvent,
  applyRoundResultEvent,
  classifyPlayerBetError,
  deriveEffectiveRoundStatus,
  formatGreedyHeaderRoundLabel,
  getBottomPanelCopy,
  getCenterStageDisplay,
  isStaleRoundEvent,
  reconcileGreedySnapshot,
  resolveRoundLockEndsAt,
} from "@/lib/greedy-phase";
import type { GreedySnapshot, RoundStatus, SnapshotRound } from "@/types/greedy";

/*
 * Regression tests for the Greedy bug report of 2026-12-15:
 * BUG 1 (player-facing bet errors), BUG 2 (phase never goes backwards),
 * BUG 3 (phase-aware bottom panel), BUG 4 (today's round header).
 */

const T0 = Date.parse("2026-12-15T06:35:00.000Z");
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();

const option = (id: string) => ({
  id,
  code: id.toUpperCase(),
  name: id,
  image_url: null,
  display_order: 1,
  payout_numerator: "5",
  payout_denominator: "1",
});

function round(over: Partial<SnapshotRound> = {}): SnapshotRound {
  return {
    id: "r-233139",
    config_version_id: "cfg",
    round_number: "233139",
    daily_round_number: 128,
    status: "betting_open",
    betting_duration_ms: 25_000,
    lock_duration_ms: 1_000,
    drawing_duration_ms: 15_000,
    result_duration_ms: 15_000,
    min_bet: "1000",
    max_single_bet: "20000",
    max_round_bet: "1000000",
    betting_started_at: iso(0),
    betting_ends_at: iso(25_000),
    drawing_started_at: null,
    result_reveal_at: null,
    options: [option("tomato"), option("corn")],
    chip_values: [],
    bettors: [],
    ...over,
  } as SnapshotRound;
}

function snapshot(r: SnapshotRound | null, over: Partial<GreedySnapshot> = {}): GreedySnapshot {
  return {
    server_time: iso(0),
    game: { code: "greedy", name: "Greedy", status: "active" },
    runtime: { status: "running", revision: "10" },
    active_config: {} as GreedySnapshot["active_config"],
    round: r,
    wallet: { id: "w1", balance: "368176", version: 5 } as GreedySnapshot["wallet"],
    my_bets: [],
    recent_history: [],
    ...over,
  };
}

const PHASES: RoundStatus[] = [
  "betting_open",
  "betting_locked",
  "drawing",
  "result_revealed",
  "settled",
  "closed",
];

describe("BUG 2: round phase never goes backwards", () => {
  it("ignores a delayed poll that still says 'betting_locked' after the draw started (round 233139)", () => {
    const drawing = snapshot(
      round({ status: "drawing", phase_seq: 4, drawing_started_at: iso(26_000), result_reveal_at: iso(41_000) }),
    );
    const stalePoll = snapshot(round({ status: "betting_locked", phase_seq: 2 }));

    const { snapshot: next } = reconcileGreedySnapshot({
      previous: drawing,
      incoming: stalePoll,
      highestRoundNumber: 233139n,
    });

    expect(next.round?.status).toBe("drawing");
    expect(next.round?.result_reveal_at).toBe(iso(41_000));
  });

  it("is monotonic for every permutation of delayed / out-of-order updates of one round", () => {
    // Deliver every phase update in many shuffled orders; the shown phase must
    // only ever move forward and must end at the latest phase.
    const updates = PHASES.map((status, i) => snapshot(round({ status, phase_seq: [1, 2, 4, 5, 7, 8][i] })));
    let seed = 7;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const rank = (s: string | undefined) => ["betting_open", "betting_locked", "result_ready", "drawing", "result_revealed", "settling", "settled", "closed"].indexOf(s ?? "");

    for (let trial = 0; trial < 200; trial += 1) {
      const order = [...updates].sort(() => rand() - 0.5);
      let current: GreedySnapshot | null = null;
      let highest: bigint | null = null;
      let lastRank = -1;
      for (const incoming of order) {
        const result = reconcileGreedySnapshot({ previous: current, incoming, highestRoundNumber: highest });
        current = result.snapshot;
        highest = result.highestRoundNumber;
        const r = rank(current.round?.status);
        expect(r).toBeGreaterThanOrEqual(lastRank);
        lastRank = r;
      }
      expect(current?.round?.status).toBe("closed");
    }
  });

  it("never goes back to an older round from a late snapshot", () => {
    const next = snapshot(round({ id: "r-233140", round_number: "233140", status: "betting_open" }));
    const old = snapshot(round({ status: "result_revealed" }));
    const { snapshot: shown } = reconcileGreedySnapshot({ previous: next, incoming: old, highestRoundNumber: 233140n });
    expect(shown.round?.id).toBe("r-233140");
  });

  it("drops stale socket events (older round, closed round, or earlier phase of the same round)", () => {
    const current = snapshot(round({ status: "drawing", phase_seq: 4 }));
    const base = { current, highestRoundNumber: 233139n };
    expect(isStaleRoundEvent({ ...base, eventRoundId: "r-233139", targetStatus: "betting_locked", eventPhaseSeq: 2 })).toBe(true);
    expect(isStaleRoundEvent({ ...base, eventRoundId: "r-233138", eventRoundNumber: "233138", targetStatus: "drawing" })).toBe(true);
    expect(isStaleRoundEvent({ ...base, eventRoundId: "r-x", closedRoundIds: new Set(["r-x"]), targetStatus: "betting_open" })).toBe(true);
    expect(isStaleRoundEvent({ ...base, eventRoundId: "r-233139", targetStatus: "result_revealed", eventPhaseSeq: 5 })).toBe(false);
  });

  it("a late 'locked' event cannot pull a drawing round back to 'Bets locked'", () => {
    const current = snapshot(round({ status: "drawing", phase_seq: 4 }));
    const after = applyRoundLockedEvent(current, { event_id: "e", round_id: "r-233139", locked_at: iso(25_000), phase_seq: 2 });
    expect(after.round?.status).toBe("drawing");

    const drawn = applyRoundDrawingEvent(snapshot(round({ status: "result_revealed", phase_seq: 5 })), {
      event_id: "e2",
      round_id: "r-233139",
      drawing_started_at: iso(26_000),
      result_reveal_at: iso(41_000),
      phase_seq: 4,
    });
    expect(drawn.round?.status).toBe("result_revealed");
  });

  it("applies forward events normally", () => {
    const locked = applyRoundLockedEvent(snapshot(round()), { event_id: "e", round_id: "r-233139", locked_at: iso(25_000), lock_ends_at: iso(26_000), phase_seq: 2 });
    expect(locked.round?.status).toBe("betting_locked");
    expect(locked.round?.lock_ends_at).toBe(iso(26_000));

    const result = applyRoundResultEvent(locked, {
      event_id: "e3",
      round_id: "r-233139",
      winning_option: { id: "corn" } as never,
      revealed_at: iso(41_000),
      top_winners: [],
      phase_seq: 5,
    });
    expect(result?.round?.status).toBe("result_revealed");
    expect(result?.round?.result?.winning_option.id).toBe("corn");
  });
});

describe("BUG 2: countdowns come from server end-times", () => {
  it("switches to 'Bets locked' the moment the server deadline passes, even before the next poll", () => {
    const r = round();
    expect(deriveEffectiveRoundStatus(r, T0 + 24_999)).toBe("betting_open");
    expect(deriveEffectiveRoundStatus(r, T0 + 25_000)).toBe("betting_locked");
  });

  it("derives the lock end from the server lock time + lock duration", () => {
    expect(resolveRoundLockEndsAt(round({ status: "betting_locked", locked_at: iso(25_100) }))).toBe(iso(26_100));
    expect(resolveRoundLockEndsAt(round({ status: "betting_locked", lock_ends_at: iso(27_000) }))).toBe(iso(27_000));
  });

  it("never shows a negative value or a stuck '0s'", () => {
    const base = { round: round(), bettingRemainingMs: -500, lockRemainingMs: -500, drawingRemainingMs: -500 };
    for (const effectivePhase of ["betting_open", "betting_locked", "drawing"] as RoundStatus[]) {
      const shown = getCenterStageDisplay({ ...base, effectivePhase });
      expect(shown.value).not.toMatch(/^-/);
      expect(shown.value).not.toBe("0s");
    }
    expect(getCenterStageDisplay({ ...base, effectivePhase: "betting_locked", lockRemainingMs: 800 }).value).toBe("1s");
    expect(getCenterStageDisplay({ ...base, effectivePhase: "drawing", drawingRemainingMs: 13_200 })).toMatchObject({
      label: "The result is coming",
      value: "14",
    });
  });
});

describe("BUG 3: the bottom panel follows the phase", () => {
  const copy = (effectivePhase: RoundStatus, extra: Partial<Parameters<typeof getBottomPanelCopy>[0]> = {}) =>
    getBottomPanelCopy({ effectivePhase, isPlacingBet: false, walletLockReason: null, operatorHeld: false, ...extra });

  it("invites bets only while betting is open", () => {
    expect(copy("betting_open")).toMatchObject({ cta: "Choose a coin and bet here ›", variant: "open" });
    expect(copy("betting_locked").cta).toBe("Bets locked — result is coming");
    expect(copy("drawing").cta).toBe("The result is coming");
    expect(copy("result_revealed").cta).toBe("Round finished — next round starting");
    expect(copy("closed").cta).toBe("Round finished — next round starting");
    for (const phase of ["betting_locked", "drawing", "result_revealed", "settled", "closed"] as RoundStatus[]) {
      expect(copy(phase).cta).not.toMatch(/Choose a coin/);
      expect(copy(phase).variant).toBe("closed");
    }
  });

  it("shows a pending state while a bet is confirming, and the lock reason when the wallet is locked", () => {
    expect(copy("betting_open", { isPlacingBet: true })).toMatchObject({ cta: "Placing bet…", variant: "pending" });
    expect(copy("betting_open", { walletLockReason: "locked" })).toMatchObject({ variant: "locked" });
  });
});

describe("BUG 4: header shows today's round, not the global round id", () => {
  it("formats the daily number from the backend", () => {
    expect(formatGreedyHeaderRoundLabel(128)).toBe("Today's Round #128");
    expect(formatGreedyHeaderRoundLabel(1)).toBe("Today's Round #1");
    expect(formatGreedyHeaderRoundLabel(undefined)).toBe("Today's Round");
    expect(formatGreedyHeaderRoundLabel(0)).toBe("Today's Round");
  });

  it("keeps the backend's daily number when a delayed poll lacks it", () => {
    const prev = snapshot(round({ daily_round_number: 128 }));
    const incoming = snapshot(round({ daily_round_number: undefined }));
    const { snapshot: next } = reconcileGreedySnapshot({ previous: prev, incoming, highestRoundNumber: null });
    expect(next.round?.daily_round_number).toBe(128);
  });
});

describe("BUG 1: bet errors are shown in player language", () => {
  it("turns the host 'diamonds are locked' refusal into a persistent, plain message", () => {
    const fromCode = classifyPlayerBetError(new ApiError("Your wallet is locked in the host app", 403, undefined, "HOST_WALLET_LOCKED"));
    const fromLegacyText = classifyPlayerBetError(new ApiError("Host wallet rejected bet debit: Player diamonds are locked", 502));
    for (const result of [fromCode, fromLegacyText]) {
      expect(result.isWalletLocked).toBe(true);
      expect(result.persistent).toBe(true);
      expect(result.message).not.toMatch(/Host wallet rejected/i);
    }
  });

  it("maps insufficient balance and timeouts without internal wording", () => {
    expect(classifyPlayerBetError(new ApiError("Insufficient wallet balance in host app", 400, undefined, "INSUFFICIENT_BALANCE")).message).toBe(
      "Not enough coins in your wallet for this bet.",
    );
    const timeout = classifyPlayerBetError(new ApiError("Host wallet did not respond to bet debit.", 504, undefined, "HOST_WALLET_TIMEOUT"));
    expect(timeout.message).not.toMatch(/Host wallet/);
    expect(timeout.persistent).toBe(true);
  });
});
