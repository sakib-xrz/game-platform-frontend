import { describe, expect, it } from "vitest";
import type { PublicBetAggregate, TeenPattiSnapshot } from "@/types/teen-patti";
import { mergeRoundPublicState } from "./teen-patti-public-state";

type Round = NonNullable<TeenPattiSnapshot["round"]>;

const bettor = (
  user_id: string,
  option_id: string,
  total_amount: string,
  bet_count = 1,
): PublicBetAggregate => ({
  round_id: "r1",
  option_id,
  user_id,
  display_name: null,
  avatar_url: null,
  total_amount,
  bet_count,
  first_bet_at: "2026-12-30T10:00:00.000Z",
  last_bet_at: "2026-12-30T10:00:01.000Z",
});

const round = (patch: Partial<Round>): Round => ({
  id: "r1",
  bettors: [],
  option_pot_totals: [],
  player_count: 0,
  round_bet_count: 0,
  ...patch,
}) as Round;

describe("mergeRoundPublicState", () => {
  it("keeps bot stakes learned from live events when a human-only snapshot arrives", () => {
    // Live events: human 5K on A, two bots on A and B.
    const live = round({
      bettors: [bettor("me", "A", "5000"), bettor("bot1", "A", "3000", 2), bettor("bot2", "B", "1000")],
      option_pot_totals: [
        { option_id: "A", total_amount: "8000" },
        { option_id: "B", total_amount: "1000" },
      ],
      player_count: 3,
      round_bet_count: 4,
    });
    // Snapshot omits bots.
    const snapshot = round({
      bettors: [bettor("me", "A", "5000")],
      option_pot_totals: [{ option_id: "A", total_amount: "5000" }],
      player_count: 1,
      round_bet_count: 1,
    });

    const merged = mergeRoundPublicState(live, snapshot);
    const pots = Object.fromEntries((merged.option_pot_totals ?? []).map((row) => [row.option_id, row.total_amount]));
    expect(pots).toEqual({ A: "8000", B: "1000" });
    expect((merged.bettors ?? []).map((row) => row.user_id).sort()).toEqual(["bot1", "bot2", "me"]);
    expect(merged.player_count).toBe(3);
    expect(merged.round_bet_count).toBe(4);
  });

  it("takes a newer human aggregate from the snapshot and raises the pot to cover it", () => {
    const live = round({
      bettors: [bettor("me", "A", "5000"), bettor("bot1", "A", "3000")],
      option_pot_totals: [{ option_id: "A", total_amount: "8000" }],
      player_count: 2,
      round_bet_count: 2,
    });
    const snapshot = round({
      bettors: [bettor("me", "A", "15000", 2), bettor("p2", "B", "500")],
      option_pot_totals: [
        { option_id: "A", total_amount: "15000" },
        { option_id: "B", total_amount: "500" },
      ],
      player_count: 2,
      round_bet_count: 3,
    });

    const merged = mergeRoundPublicState(live, snapshot);
    const pots = Object.fromEntries((merged.option_pot_totals ?? []).map((row) => [row.option_id, row.total_amount]));
    // me 15K + bot1 3K on A.
    expect(pots).toEqual({ A: "18000", B: "500" });
    expect((merged.bettors ?? []).find((row) => row.user_id === "me")?.total_amount).toBe("15000");
    expect(merged.player_count).toBe(3);
  });

  it("drops bettors from another round", () => {
    const live = round({ bettors: [{ ...bettor("bot1", "A", "3000"), round_id: "old" }] });
    const merged = mergeRoundPublicState(live, round({}));
    expect(merged.bettors).toEqual([]);
  });
});
