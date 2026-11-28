/**
 * Plain-Bangla explanations and the exact arithmetic behind the numbers the
 * admin console shows. The formulas mirror the backend
 * (game-platform-backend/src/modules/game-bot/profit-steering.service.ts and
 * select-round-winner.ts); keep them in sync when those change.
 */
import type { HouseProfitSettings } from "@/types/admin";

/** percentOfCoins from the backend: pct with two decimals of precision, rounded down. */
export const percentOfCoins = (amount: bigint, pct: number): bigint => {
  if (!Number.isFinite(pct) || pct <= 0 || amount <= 0n) return 0n;
  return (amount * BigInt(Math.round(pct * 100))) / 10_000n;
};

export const BIG_WINS_FACTOR = {
  careful: { numerator: 1n, denominator: 2n, label: "অর্ধেক" },
  balanced: { numerator: 1n, denominator: 1n, label: "যেমন আছে" },
  open: { numerator: 2n, denominator: 1n, label: "দ্বিগুণ" },
} as const;

const toCoins = (value: string): bigint => {
  try {
    return /^\d+$/.test(value.trim()) ? BigInt(value.trim()) : 0n;
  } catch {
    return 0n;
  }
};

export type ProfitRuleOutcome = {
  /** Of every 100 coins bet, roughly how many the company keeps / players get back. */
  per100: { company: number; players: number };
  /** Largest total real players can win in one round (0 = no cap from these rules). */
  roundCap: bigint;
  /** Losing this much in one business day freezes player wins until tomorrow. */
  dailyLossLimit: bigint;
  /** Normal-mode return to players is kept between these. */
  rtpRange: { floor: number; ceiling: number };
  /** Highest return a losing player can be given back. */
  giveBack: { boostPct: number; ceiling: number; windowDays: number };
  /** Weekly guarantee: when it starts and how much a round may pay during recovery. */
  weekly: { enabled: boolean; minProfitPct: number; startsAfter: bigint; recoveryCapPctOfStake: number };
};

/** What a set of house-profit settings means in practice. */
export const explainProfitRules = (settings: HouseProfitSettings): ProfitRuleOutcome => {
  const dailyLossLimit = toCoins(settings.max_daily_loss_coins);
  const factor = BIG_WINS_FACTOR[settings.big_wins_mode] ?? BIG_WINS_FACTOR.balanced;
  const baseCap = percentOfCoins(dailyLossLimit, settings.round_payout_cap_pct_of_daily_loss);
  const company = Number.isFinite(settings.target_house_profit_pct) ? settings.target_house_profit_pct : 0;
  const players = Number.isFinite(settings.target_player_rtp_pct) ? settings.target_player_rtp_pct : 0;
  return {
    per100: { company, players },
    roundCap: (baseCap * factor.numerator) / factor.denominator,
    dailyLossLimit,
    rtpRange: { floor: Math.min(settings.rtp_floor_pct, settings.rtp_ceiling_pct), ceiling: Math.max(settings.rtp_floor_pct, settings.rtp_ceiling_pct) },
    giveBack: {
      boostPct: settings.give_back_lost_pct,
      ceiling: Math.max(players, settings.give_back_rtp_ceiling_pct),
      windowDays: settings.give_back_window_days,
    },
    weekly: {
      enabled: settings.weekly_guarantee_enabled,
      minProfitPct: settings.min_weekly_profit_pct,
      startsAfter: toCoins(settings.weekly_min_wagered_coins),
      recoveryCapPctOfStake: settings.weekly_recovery_payout_cap_pct,
    },
  };
};

/**
 * How often a player may win when the target return is `rtpPct` and a win
 * pays `multiplier`×: win rate = return ÷ multiplier (e.g. 40% at 2x = 20%).
 */
export const winRateFor = (rtpPct: number, multiplier: number): number =>
  multiplier > 0 ? Math.min(100, Math.max(0, rtpPct / multiplier)) : 0;

export type OptionMath = {
  code: string;
  /** Chance this option wins a round, in %. */
  chancePct: number;
  /** Win pays this many times the bet (bet included). */
  multiplier: number;
  /** Of 100 coins bet on this option, coins paid back on average. */
  returnPer100: number;
};

/** Natural odds of a weighted-option game (before profit steering). */
export const optionMath = (
  options: Array<{ code: string; probability_weight: string | number; payout_numerator: string | number; payout_denominator: string | number; is_enabled?: boolean }>,
): { options: OptionMath[]; totalWeight: number; worstReturn: number; overLimit: boolean } => {
  const enabled = options.filter((option) => option.is_enabled !== false);
  const totalWeight = enabled.reduce((sum, option) => sum + Math.max(0, Number(option.probability_weight) || 0), 0);
  const rows = enabled.map((option) => {
    const weight = Math.max(0, Number(option.probability_weight) || 0);
    const denominator = Number(option.payout_denominator) || 0;
    const multiplier = denominator > 0 ? (Number(option.payout_numerator) || 0) / denominator : 0;
    const chancePct = totalWeight > 0 ? (weight / totalWeight) * 100 : 0;
    return { code: option.code, chancePct, multiplier, returnPer100: chancePct * multiplier };
  });
  const worstReturn = rows.reduce((max, row) => Math.max(max, row.returnPer100), 0);
  return { options: rows, totalWeight, worstReturn, overLimit: worstReturn > 100 };
};

/** Teen Patti: three decks, the winner is paid winner_payout_bps / 10000 × stake. */
export const teenPattiMath = (winnerPayoutBps: number, rakeBps: number) => {
  const multiplier = winnerPayoutBps / 10_000;
  const chancePct = 100 / 3;
  return {
    multiplier,
    chancePct,
    returnPer100: chancePct * multiplier,
    rakePct: rakeBps / 100,
  };
};

/** Short plain-language meaning of each headline metric, for InfoTips. */
export const METRIC_MEANING = {
  bets: "এই সময়ে আসল প্লেয়াররা মোট যত কয়েন বেট করেছে। বটের বেট ধরা হয় না।",
  payout: "প্লেয়াররা জিতে মোট যত কয়েন পেয়েছে (বেটের কয়েনসহ)।",
  refund: "বাতিল হওয়া রাউন্ডে প্লেয়ারদের যত কয়েন ফেরত দেওয়া হয়েছে।",
  profit: "কোম্পানির লাভ = বেট − প্লেয়ারকে ফেরত − রিফান্ড। ঋণাত্মক হলে সেটা লস।",
  kept: "মোট বেটের কত শতাংশ কোম্পানি রেখেছে। যেমন 60% মানে প্রতি 100 কয়েন বেটে 60 কয়েন কোম্পানির।",
  rtp: "RTP (Return to Player): মোট বেটের কত শতাংশ প্লেয়াররা জিতে ফেরত পায়। কোম্পানির রাখা % + RTP = 100%।",
  coinsAdded: "প্লেয়াররা হোস্ট অ্যাপ থেকে গেমে যত কয়েন এনেছে (টপ-আপ)।",
  withdrawn: "প্লেয়াররা গেম থেকে হোস্ট অ্যাপে যত কয়েন ফিরিয়ে নিয়েছে।",
  activePlayers: "এই সময়ে অন্তত একটি বেট করেছে এমন আসল প্লেয়ার।",
  losingPlayers: "এই সময়ে যাদের বেট, জয় আর রিফান্ড মিলিয়ে হিসাব ঋণাত্মক — অর্থাৎ যারা হেরেছে।",
} as const;
