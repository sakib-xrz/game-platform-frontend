import { unpackPublicBets } from "./bet-packet";
import { expect, it, vi } from "vitest";
import { mergeBettorBatch } from "./greedy-phase";
import { applyTableBatch } from "./teen-patti-public-state";
import type { PublicBetPlacedEvent, TeenPattiSnapshot } from "@/types/teen-patti";

const time = "2027-01-02T05:00:00.000Z";
const rows = Array.from({ length: 500 }, (_, i) => ({
  round_id: "one", option_id: "A", user_id: String(i),
  display_name: "P" + i, avatar_url: null,
  total_amount: "10", bet_count: 1, first_bet_at: time, last_bet_at: time,
}));

it("keeps 500 wheel bettors and the newer total through packet retries", () => {
  const next = { ...rows[0], total_amount: "20", bet_count: 2, display_name: null };
  const merged = mergeBettorBatch([], [...rows, next, rows[0]]);
  expect(merged).toHaveLength(500);
  expect(merged[0]).toMatchObject({ display_name: "P0", total_amount: "20" });
  expect(mergeBettorBatch(merged, rows)).toBe(merged);
  expect(rows[0].bet_count).toBe(1);
});

it("handles a reversed table packet, a bad row and a different round without losing the pot", () => {
  const events: PublicBetPlacedEvent[] = rows.map((row, i) => ({
    ...row, event_id: String(i), bet_id: String(i), amount: "10",
    accepted_at: time, user_total_amount: "10", option_total_amount: String(10 * (i + 1)),
    player_count: i + 1, round_bet_count: i + 1,
  }));
  const snapshot = {
    player: { user_id: "0", display_name: null, avatar_url: null },
    round: { id: "one", options: [{ id: "A" }], bettors: [], player_count: 0, round_bet_count: 0 },
  } as unknown as TeenPattiSnapshot;
  const recover = vi.fn();
  const next = applyTableBatch(snapshot, [
    ...events.reverse(), { ...events[0], amount: "-1" }, { ...events[0], round_id: "two" },
  ], recover);
  expect(recover).toHaveBeenCalledOnce();
  expect(next?.round?.bettors).toHaveLength(500);
  expect(next?.round?.round_bet_count).toBe(500);
  expect(next?.round?.player_count).toBe(500);
  expect(next?.round?.option_pot_totals).toEqual([{ option_id: "A", total_amount: "5000" }]);
  expect(next?.player.display_name).toBe("P0");
  expect(snapshot.round?.bettors).toEqual([]);
  expect(applyTableBatch(next, events, recover)).toBe(next);
});

it("unpacks 500 exact public rows without coercing amounts or dropping legacy events", () => {
  const { user_id, display_name, ...common } = rows[0];
  const packet = { common, fields: ["user_id", "display_name"], rows: rows.map(r => [r.user_id, r.display_name]) };
  expect(packet.rows[0]).toEqual([user_id, display_name]);
  expect(unpackPublicBets(packet)).toEqual(rows);
  expect(unpackPublicBets(rows)).toBe(rows);
  expect(unpackPublicBets({ ...packet, rows: [[1]] })).toEqual([]);
});
