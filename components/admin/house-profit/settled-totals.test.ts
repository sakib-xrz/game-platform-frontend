import { expect, test } from "vitest";
import { settledTotals } from "./settled-totals";

test("includes losses in profit and weights returns by stake", () => {
  expect(settledTotals([
    { wagered: "900", profit: "90" },
    { wagered: "100", profit: "-40" },
  ])).toEqual({ wagered: "1000", profit: "50", rtp_pct: 95 });
});
test("handles no play and negative totals", () => {
  expect(settledTotals([]).rtp_pct).toBeNull();
  expect(settledTotals([{ wagered: "10", profit: "-5" }]).rtp_pct).toBe(150);
});
