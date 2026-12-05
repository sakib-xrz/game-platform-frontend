import { describe, expect, it } from "vitest";
import { explainProfitRules, optionMath, percentOfCoins, teenPattiMath, winRateFor } from "./admin-explain";
import type { HouseProfitSettings } from "@/types/admin";

const defaults: HouseProfitSettings = {
  target_house_profit_pct: 60,
  target_player_rtp_pct: 40,
  max_daily_loss_coins: "3000000",
  give_back_lost_pct: 10,
  give_back_window_days: 8,
  big_wins_mode: "balanced",
  weekly_guarantee_enabled: true,
  min_weekly_profit_pct: 55,
  anti_profit_exit_enabled: true,
  round_payout_cap_pct_of_daily_loss: 10,
  weekly_recovery_payout_cap_pct: 20,
  weekly_min_wagered_coins: "100000",
  rtp_floor_pct: 20,
  rtp_ceiling_pct: 60,
  give_back_rtp_ceiling_pct: 80,
  outcome_mode: "steered",
};

describe("admin-explain mirrors the backend formulas", () => {
  it("percentOfCoins matches the backend helper", () => {
    expect(percentOfCoins(3_000_000n, 10)).toBe(300_000n);
    expect(percentOfCoins(1000n, 12.5)).toBe(125n);
    expect(percentOfCoins(1000n, 0)).toBe(0n);
  });

  it("explains default rules: 60/40 split and a 3 লাখ round cap", () => {
    const outcome = explainProfitRules(defaults);
    expect(outcome.per100).toEqual({ company: 60, players: 40 });
    expect(outcome.roundCap).toBe(300_000n);
    expect(outcome.dailyLossLimit).toBe(3_000_000n);
  });

  it("applies the big wins factor to the round cap", () => {
    expect(explainProfitRules({ ...defaults, big_wins_mode: "careful" }).roundCap).toBe(150_000n);
    expect(explainProfitRules({ ...defaults, big_wins_mode: "open" }).roundCap).toBe(600_000n);
  });

  it("computes win rate as return divided by multiplier", () => {
    expect(winRateFor(40, 2)).toBe(20);
    expect(winRateFor(40, 0)).toBe(0);
  });

  it("computes natural option odds and flags returns above 100%", () => {
    const math = optionMath([
      { code: "A", probability_weight: 50, payout_numerator: 2, payout_denominator: 1 },
      { code: "B", probability_weight: 50, payout_numerator: 3, payout_denominator: 1 },
    ]);
    expect(math.options[0]!.chancePct).toBe(50);
    expect(math.options[1]!.returnPer100).toBe(150);
    expect(math.overLimit).toBe(true);
  });

  it("explains Teen Patti payout", () => {
    expect(teenPattiMath(20000, 500).returnPer100).toBeCloseTo(66.67, 1);
    expect(teenPattiMath(20000, 500).rakePct).toBe(5);
  });
});
