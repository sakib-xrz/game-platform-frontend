import { describe, expect, it } from "vitest";
import { validateProfitSettings } from "./house-profit-labels";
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

describe("validateProfitSettings (mirrors backend rules)", () => {
  it("in fair mode accepts 95% RTP and ignores the old engine's limits", () => {
    expect(validateProfitSettings({ ...defaults, outcome_mode: "fair", target_house_profit_pct: 5, target_player_rtp_pct: 95 })).toEqual({});
  });

  it("in fair mode rejects a player RTP under 50%", () => {
    expect(validateProfitSettings({ ...defaults, outcome_mode: "fair" }).target_player_rtp_pct).toBeTruthy();
  });

  it("in steered mode still checks the give-back ceiling", () => {
    expect(validateProfitSettings({ ...defaults, target_house_profit_pct: 5, target_player_rtp_pct: 95 }).give_back_rtp_ceiling_pct).toBeTruthy();
  });

  it("accepts the defaults", () => {
    expect(validateProfitSettings(defaults)).toEqual({});
  });

  it("explains invalid values in Bangla", () => {
    const errors = validateProfitSettings({ ...defaults, max_daily_loss_coins: "0", give_back_lost_pct: 70, target_player_rtp_pct: 30, rtp_floor_pct: 70 });
    expect(errors.max_daily_loss_coins).toMatch(/কমপক্ষে/);
    expect(errors.give_back_lost_pct).toMatch(/বেশি হতে পারবে না/);
    expect(errors.target_player_rtp_pct).toMatch(/১০০%/);
    expect(errors.rtp_floor_pct).toBeDefined();
  });

  it("rejects non-integer coin amounts", () => {
    expect(validateProfitSettings({ ...defaults, max_daily_loss_coins: "12.5" }).max_daily_loss_coins).toBeDefined();
  });
});
