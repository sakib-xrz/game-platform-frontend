import { expect, it } from "vitest";
import type { GreedySnapshot } from "@/types/greedy";
import { openTable, openWheel, resultDisplayMs, snapshotOffset } from "./round-transition";

const start = Date.parse("2027-01-02T04:00:00Z");
const iso = (ms: number) => new Date(start + ms).toISOString();
const options = [{
  id: "a", code: "A", name: "A", image_url: null, display_order: 1,
  payout_numerator: "2", payout_denominator: "1",
}];
const chip_values = [{ id: "c", amount: "1", display_order: 1 }];
const event = {
  event_id: "open-2", round_number: "2", round_id: "new", options, chip_values,
  betting_started_at: iso(0), betting_ends_at: iso(30_000),
};
const current = {
  game: { code: "greedy", name: "Greedy", status: "active" },
  runtime: { status: "running", revision: "2" },
  active_config: {
    id: "cfg", version: 1, options, chip_values,
    betting_duration_ms: 30_000, lock_duration_ms: 1000,
    drawing_duration_ms: 10_000, result_duration_ms: 5000,
    min_bet: "1", max_single_bet: "10", max_round_bet: "100",
  },
  server_time: iso(-5000), round: null, recent_history: [], my_bets: [],
  wallet: { version: 2, balance: "50" } as GreedySnapshot["wallet"],
};

it("gives a fresh result five seconds but never restarts a delayed result", () => {
  expect(resultDisplayMs(5000, 200, true)).toBe(5000);
  expect(resultDisplayMs(5000, 200, false)).toBe(4800);
  expect(resultDisplayMs(5000, 2700, true)).toBe(2300);
  expect(resultDisplayMs(5000, 5400, true)).toBe(0);
  expect(resultDisplayMs(3000, 150, true)).toBe(3000);
});

it("uses the new window immediately, with no previous bets or winner", () => {
  const earlier = openWheel(current, { ...event, round_id: "old", round_number: "1" }, start)!;
  const prior = {
    ...earlier, my_bets: [{ round_id: "old" }] as GreedySnapshot["my_bets"],
    round: { ...earlier.round!, status: "settled",
      result: { round_id: "old", revealed_at: iso(-5000), winning_option: options[0], top_winners: [] } },
  };
  const next = openWheel(prior, event, start + 180)!;
  expect(next.round).toMatchObject({ id: "new", status: "betting_open", result: null, bettors: [] });
  expect(next.wallet).toBe(prior.wallet);
  expect(next.my_bets).toEqual([]);
  expect(openWheel(next, event, start + 5000)).toBeNull();
  expect(openWheel(next, { ...event, round_number: "1", round_id: "old" }, start)).toBeNull();
});

it("opens Teen Patti from the public preview even with a null pre-deal commitment", () => {
  const table = {
    ...current, active_config: { ...current.active_config, rake_bps: 50 },
    player: { user_id: "u", display_name: null, avatar_url: null },
  };
  const opened = { ...event, preview_cards: [{ option_id: "a", card: "AS" }],
    rake_bps: 50, result_commitment: null };
  expect(openTable(table, opened, start + 100)?.round).toMatchObject({
    round_bet_count: 0, result: null, preview_cards: opened.preview_cards, betting_ends_at: iso(30_000),
  });
  expect(openTable(table, { ...opened, preview_cards: [] }, start)).toBeNull();
});

it("requires a live window, running game and matching configuration", () => {
  expect(openWheel(current, event, start + 30_000)).toBeNull();
  expect(openWheel(current, { ...event, betting_ends_at: iso(20_000) }, start)).toBeNull();
  expect(openWheel(current, { ...event, options: [{ ...options[0], id: "new" }] }, start)).toBeNull();
  expect(openWheel({ ...current, runtime: { status: "paused", revision: "3" } }, event, start)).toBeNull();
});

it("does not add 5.4 seconds to a running clock when an old response arrives", () => {
  expect(snapshotOffset(iso(0), start + 5400, -100, 5500)).toBe(-100);
  expect(snapshotOffset(iso(0), start + 5400, null, 5500)).toBe(-5400);
  expect(snapshotOffset(iso(0), start + 100, -200, 150)).toBe(-100);
});
