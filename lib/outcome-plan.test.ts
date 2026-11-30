import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { actualResult, buildPlanRequest, changeLabel, explainPlan, formatChangeValue, groupReminders, meetsChange, PLAN_GAMES, reminderText, splitBudget, sumCoins, UNTIL_STOPPED, validatePlanForm, type PlanForm } from "./outcome-plan";
import type { OutcomePlanReminder, OutcomePlanReminderCode, SuggestedChange } from "@/types/admin";

const loss: PlanForm = { games: [...PLAN_GAMES], direction: "loss", pct: "10", duration: "24", total: "100003", custom: null };
const profit: PlanForm = { games: ["greedy"], direction: "profit", pct: "10", duration: UNTIL_STOPPED, total: "", custom: null };

describe("plan budgets", () => {
  it("splits without losing or adding a coin, even for huge totals", () => {
    for (const total of ["100003", "4", "999999999999999"]) {
      expect(sumCoins(Object.values(splitBudget(total, PLAN_GAMES)))).toBe(total);
    }
    expect(Object.values(splitBudget("100003", PLAN_GAMES))).toEqual(["25001", "25001", "25001", "25000"]);
    expect(splitBudget("", PLAN_GAMES)).toEqual({});
  });
});

describe("plan form", () => {
  it("accepts valid plans and builds the request", () => {
    expect(validatePlanForm(loss)).toEqual({});
    expect(validatePlanForm(profit)).toEqual({});
    expect(buildPlanRequest(profit)).toEqual({ direction: "profit", target_pct: 10, duration_hours: null, games: [{ game_code: "greedy", loss_budget_coins: null }] });
    const custom = buildPlanRequest({ ...loss, games: ["greedy", "lucky-77"], custom: { greedy: "5", "lucky-77": "7" } });
    expect(custom.games.map((game) => game.loss_budget_coins)).toEqual(["5", "7"]);
    expect(custom.duration_hours).toBe(24);
  });

  it.each([
    ["games", { ...loss, games: [] }],
    ["pct", { ...loss, pct: "31" }],
    ["pct", { ...loss, pct: "0" }],
    ["pct", { ...loss, pct: "" }],
    ["pct", { ...loss, pct: "1e1" }],
    ["pct", { ...loss, pct: "-5" }],
    ["pct", { ...profit, pct: "90.5" }],
    ["duration", { ...loss, duration: UNTIL_STOPPED }],
    ["budget", { ...loss, total: "" }],
    ["budget", { ...loss, total: "3" }],
    ["budget", { ...loss, custom: { greedy: "5" } }],
    ["budget", { ...profit, total: "0" }],
  ] as Array<[string, PlanForm]>)("reports a problem with %s", (field, form) => {
    expect(Object.keys(validatePlanForm(form))).toContain(field);
  });

  it("explains targets and results in plain words", () => {
    expect(explainPlan("loss", 10)).toContain("110 কয়েন ফেরত");
    expect(explainPlan("profit", 12.5)).toContain("87.5 কয়েন ফেরত");
    expect(actualResult(-3)).toBe("লস 3%");
    expect(actualResult(8.2)).toBe("লাভ 8.2%");
    expect(actualResult(null)).toBe("এখনো বেট নেই");
  });
});

describe("plan reminders", () => {
  const codes: OutcomePlanReminderCode[] = [
    "WORKER_NOT_READY", "BOT_POLICY_OFF", "PLAN_RUNNING", "UNSAFE_PAYOUTS", "DAILY_LIMIT_USED", "ROUND_CAP_LOW", "DAILY_LIMIT_BELOW_BUDGET", "WIN_TARGETS_ACTIVE", "WEEKLY_GUARANTEE",
    "RTP_LIMITS", "ANTI_PROFIT", "GIVE_BACK", "COOLING_AND_JACKPOT", "AFTER_NORMAL_TARGET", "AFTER_RECOVERY", "AFTER_ANTI_PROFIT", "AFTER_GIVE_BACK",
  ];
  it("explains every code in Bangla", () => {
    for (const code of codes) {
      const text = reminderText({ code, values: {} });
      expect(/[ঀ-৿]/.test(text.title) && /[ঀ-৿]/.test(text.detail)).toBe(true);
      expect(text.title + text.detail).not.toMatch(/undefined|NaN/);
    }
  });

  it("joins only reminders that are exactly the same", () => {
    const item = (game_code: OutcomePlanReminder["game_code"], cap: string): OutcomePlanReminder => ({ code: "ROUND_CAP_LOW", level: "warning", game_code, values: { cap }, fix: "bot_policy" });
    const groups = groupReminders([item("greedy", "5"), item("lucky-77", "5"), item("teen-patti", "6")]);
    expect(groups.map((group) => group.games)).toEqual([["greedy", "lucky-77"], ["teen-patti"]]);
  });
});

describe("suggested changes", () => {
  const change = (over: Partial<SuggestedChange>): SuggestedChange => ({ target: "house_profit", field: "max_daily_loss_coins", current: "1", suggested: "1500000", at_least: true, ...over });

  it("uses the same field names as the settings forms", () => {
    const fields: Array<[SuggestedChange["target"], string]> = [
      ["house_profit", "max_daily_loss_coins"], ["house_profit", "round_payout_cap_pct_of_daily_loss"], ["house_profit", "target_house_profit_pct"],
      ["house_profit", "weekly_guarantee_enabled"], ["house_profit", "anti_profit_exit_enabled"], ["house_profit", "give_back_lost_pct"],
      ["bot_policy", "enabled"], ["bot_policy", "max_human_payout_per_round"],
    ];
    for (const [target, field] of fields) expect(changeLabel({ target, field }).field).not.toBe(field);
    expect(formatChangeValue(change({}), "1500000")).toContain("কয়েন");
    expect(formatChangeValue(change({ field: "round_payout_cap_pct_of_daily_loss" }), 50)).toBe("50%");
    expect(formatChangeValue(change({ target: "bot_policy", field: "enabled" }), true)).toBe("চালু");
  });

  it("knows when a value is enough, without losing big coin amounts", () => {
    expect(meetsChange(change({}), "1500000")).toBe(true);
    expect(meetsChange(change({}), "1499999")).toBe(false);
    expect(meetsChange(change({}), "")).toBe(false);
    expect(meetsChange(change({ suggested: "9007199254740993" }), "9007199254740992")).toBe(false);
    expect(meetsChange(change({ suggested: 50 }), Number.NaN)).toBe(false);
    expect(meetsChange(change({ suggested: 50 }), 60)).toBe(true);
    expect(meetsChange(change({ suggested: 0, at_least: false }), 5)).toBe(false);
    expect(meetsChange(change({ suggested: false, at_least: false }), false)).toBe(true);
    expect(meetsChange(change({ suggested: null }), 10)).toBe(false);
  });

  it("never joins games that need different values, and explains a small budget", () => {
    const item = (game_code: OutcomePlanReminder["game_code"], suggested: string): OutcomePlanReminder => ({ code: "ROUND_CAP_LOW", level: "warning", game_code, values: {}, fix: "house_profit", changes: [change({ suggested })] });
    expect(groupReminders([item("greedy", "5"), item("lucky-77", "6"), item("teen-patti", "5")])).toHaveLength(2);
    expect(reminderText({ code: "ROUND_CAP_LOW", values: { cap: "1", needed: "2", net_loss: "3", budget: "1" } }).detail).toContain("বাজেট");
    expect(reminderText({ code: "ROUND_CAP_LOW", values: { cap: "1", needed: "2" } }).detail).not.toContain("বাজেট");
  });
});

describe("plan API proxy", () => {
  it("allows only the plan endpoints", () => {
    // The module is server-only, so read its allowlist from the source.
    const source = readFileSync(join(__dirname, "admin-bff-scoped.ts"), "utf8");
    const routes = [...source.matchAll(/method: "(GET|POST|PUT)", pattern: \/(\^plans.*)\/ \}/g)].map((match) => ({ method: match[1]!, pattern: new RegExp(match[2]!) }));
    expect(routes).toHaveLength(3);
    const allowed = (method: string, path: string) => routes.some((route) => route.method === method && route.pattern.test(path));
    expect(allowed("GET", "plans")).toBe(true);
    for (const path of ["plans/preview", "plans/start", "plans/stop-all", "plans/cmx3jm3m80000/stop"]) expect(allowed("POST", path)).toBe(true);
    for (const path of ["plans", "plans/x/y/stop", "plans/..%2Fx/stop", "plans/x/delete"]) expect(allowed("POST", path)).toBe(false);
    expect(allowed("PUT", "plans/start")).toBe(false);
  });
});
