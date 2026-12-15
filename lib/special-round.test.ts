import { describe, expect, it } from "vitest";
import { greedyDrawFocusIndex } from "@/lib/greedy-draw-focus";
import { applyRoundDrawingEvent, applyRoundResultEvent } from "@/lib/greedy-phase";
import { playerRoundPayout, specialCornerIndex, winningOptionIds } from "@/lib/special-round";
import type { GreedySnapshot, PublicOption, RoundResult, SnapshotRound } from "@/types/greedy";

const option = (id: string, mult: number, order: number): PublicOption => ({
  id,
  code: id.toUpperCase(),
  name: id,
  image_url: null,
  display_order: order,
  payout_numerator: String(mult),
  payout_denominator: "1",
});
const MONK = [
  option("banana", 50, 1), option("coconut", 24, 2), option("pineapple", 14, 3), option("mango", 10, 4),
  option("watermelon", 9, 5), option("starfruit", 7, 6), option("berries", 5, 7), option("gem", 3, 8),
];
const bet = (opt: PublicOption, amount: number) => ({ amount: String(amount), option: opt });
const special = (type: string, side: "left" | "right", ids: string[]): RoundResult => ({
  round_id: "r1",
  revealed_at: new Date().toISOString(),
  winning_option: { ...option(`special:${type}`, 0, 0), code: type, name: type },
  special: { type, label: type, side, winning_option_ids: ids },
  top_winners: [],
});

describe("special round payouts shown to the player", () => {
  it("JACKPOT pays only Monkey Crown Gem (1,000 → 3,000); fruit bets lose", () => {
    const result = special("JACKPOT", "right", ["gem"]);
    const totals = playerRoundPayout([bet(MONK[0]!, 1_000), bet(MONK[7]!, 1_000)], result);
    expect(totals).toEqual({ stake: 2_000n, winningStake: 1_000n, payout: 3_000n });
    expect([...winningOptionIds(result)]).toEqual(["gem"]);
  });

  it("FRUITS pays all 7 fruits at their own multipliers, never the gem", () => {
    const result = special("FRUITS", "left", MONK.slice(0, 7).map((item) => item.id));
    const bets = MONK.map((item) => bet(item, 1_000));
    const totals = playerRoundPayout(bets, result);
    expect(totals.winningStake).toBe(7_000n);
    expect(totals.payout).toBe(1_000n * (50n + 24n + 14n + 10n + 9n + 7n + 5n));
    expect(winningOptionIds(result).has("gem")).toBe(false);
  });

  it("a normal round still pays only its single winner", () => {
    const result: RoundResult = { round_id: "r", revealed_at: null, winning_option: MONK[3]!, top_winners: [] };
    expect(playerRoundPayout([bet(MONK[3]!, 2_000), bet(MONK[0]!, 500)], result).payout).toBe(20_000n);
  });
});

describe("draw highlight lands on the corner label", () => {
  const base = { isDrawing: true, optionCount: 8, durationMs: 4_000, drawingMs: 0, stopIndex: null, serverOffsetMs: 0 };
  it("ends on index 8 (left) / 9 (right) after cycling the options", () => {
    const started = new Date(Date.now() - 4_000).toISOString();
    const reveal = new Date(Date.now()).toISOString();
    expect(greedyDrawFocusIndex({ ...base, drawingStartedAt: started, resultRevealAt: reveal, specialSide: "left" })).toBe(specialCornerIndex(8, "left"));
    expect(greedyDrawFocusIndex({ ...base, drawingStartedAt: started, resultRevealAt: reveal, specialSide: "right" })).toBe(9);
  });
  it("is still on an option early in the draw", () => {
    const started = new Date(Date.now() - 200).toISOString();
    const reveal = new Date(Date.now() + 3_800).toISOString();
    const index = greedyDrawFocusIndex({ ...base, drawingStartedAt: started, resultRevealAt: reveal, specialSide: "left" });
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(8);
  });
});

describe("special events keep the round consistent", () => {
  const round = (): SnapshotRound => ({
    id: "r1", config_version_id: "c", round_number: "10", status: "betting_locked", phase_seq: 2,
    betting_duration_ms: 30_000, lock_duration_ms: 1_000, drawing_duration_ms: 4_000, result_duration_ms: 4_000,
    min_bet: "1", max_single_bet: "1", max_round_bet: "1", betting_started_at: null, betting_ends_at: null,
    drawing_started_at: null, result_reveal_at: null, options: MONK, chip_values: [], bettors: [], result: null,
  });
  const snap = (): GreedySnapshot => ({
    server_time: "", game: { code: "g", name: "g", status: "active" }, runtime: { status: "running", revision: "1" },
    active_config: { id: "c", version: 1, betting_duration_ms: 1, lock_duration_ms: 1, drawing_duration_ms: 1, result_duration_ms: 1, min_bet: "1", max_single_bet: "1", max_round_bet: "1", options: MONK, chip_values: [] },
    round: round(), wallet: { id: "w", user_id: "u", currency_id: "c", balance: "0", version: 1, created_at: "", updated_at: "", currency: { id: "c", code: "C", name: "C", symbol: null, is_active: true } },
    my_bets: [], recent_history: [],
  });

  it("drawing event carries the corner; result event accepts the special label", () => {
    const sp = { type: "JACKPOT", label: "JACKPOT", side: "right" as const, winning_option_ids: ["gem"] };
    const drawing = applyRoundDrawingEvent(snap(), { event_id: "e", round_id: "r1", phase_seq: 4, drawing_started_at: new Date().toISOString(), result_reveal_at: new Date().toISOString(), special: sp });
    expect(drawing.round?.special).toEqual(sp);
    const revealed = applyRoundResultEvent(drawing, {
      event_id: "e2", round_id: "r1", phase_seq: 5, revealed_at: new Date().toISOString(), top_winners: [],
      winning_option: { id: "special:JACKPOT", code: "JACKPOT", name: "JACKPOT", image_url: null, payout_numerator: "0", payout_denominator: "1" },
      winning_option_index: null, special: sp,
    });
    expect(revealed).not.toBeNull();
    expect(revealed!.round?.result?.special).toEqual(sp);
    expect(revealed!.round?.status).toBe("result_revealed");
  });
});
