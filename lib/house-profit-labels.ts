import type {
  BotPolicySettings,
  ConfigSource,
  HouseProfitGameCode,
  HouseProfitGameStatus,
  HouseProfitSettings,
  SteeringMode,
} from "@/types/admin";

export const GAME_NAMES_BN: Record<HouseProfitGameCode, string> = {
  default: "সব গেমের ডিফল্ট",
  greedy: "গ্রিডি",
  "greedy-classic": "মাঙ্কি হুইল",
  "lucky-77": "লাকি 77",
  "teen-patti": "তিন পাত্তি",
};

/** Bangla game name for any game code the backend sends (GREEDY, greedy-classic, lucky_77…). */
export const gameNameBn = (code: string | null | undefined, fallback = ""): string => {
  const key = (code ?? "").toLowerCase().replaceAll("_", "-");
  return key in GAME_NAMES_BN && key !== "default" ? GAME_NAMES_BN[key as HouseProfitGameCode] : fallback || (code ?? "");
};

export const GAME_CODES: HouseProfitGameCode[] = ["default", "greedy", "greedy-classic", "lucky-77", "teen-patti"];

export const SOURCE_LABELS_BN: Record<ConfigSource, { label: string; hint: string }> = {
  game: { label: "এই গেমের নিজস্ব সেটিং", hint: "এই গেম নিজের আলাদা সেটিং দিয়ে চলছে।" },
  default: { label: "ডিফল্ট থেকে নেওয়া", hint: "এই গেমের নিজস্ব সেটিং নেই, তাই “সব গেমের ডিফল্ট” সেটিং দিয়ে চলছে। এখানে সেভ করলে এই গেমের জন্য আলাদা সেটিং তৈরি হবে।" },
  built_in: { label: "সিস্টেমের মূল মান", hint: "এখনো কেউ কোনো সেটিং সেভ করেনি, সিস্টেমের মূল মান চলছে।" },
};

export const STATUS_LABELS_BN: Record<HouseProfitGameStatus, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  meeting_target: { label: "লক্ষ্য পূরণ", variant: "success" },
  below_target: { label: "লাভ, তবে লক্ষ্যের নিচে", variant: "warning" },
  losing: { label: "লসে আছে", variant: "destructive" },
  no_bets: { label: "এখনো বেট নেই", variant: "secondary" },
  plan_running: { label: "লাভ/লস প্ল্যান চলছে", variant: "secondary" },
};

export const MODE_LABELS_BN: Record<SteeringMode, { label: string; meaning: string; tone: "danger" | "warning" | "info" | "ok" }> = {
  OUTCOME_PLAN: { label: "লাভ/লস প্ল্যান", meaning: "“লাভ/লস কন্ট্রোল” ট্যাবে চালু করা প্ল্যানের টার্গেট ও সীমা মেনে ফল ঠিক হচ্ছে।", tone: "info" },
  CIRCUIT_BREAKER_EMERGENCY: { label: "জরুরি ব্রেক — পেআউট বন্ধ", meaning: "আজকের লস দৈনিক সর্বোচ্চ সীমা ছুঁয়েছে। আজ আর কোনো প্লেয়ার জিতবে না। সীমা বাড়ালে বা পরের দিন শুরু হলে স্বাভাবিক হবে।", tone: "danger" },
  WEEKLY_GUARANTEE_RECOVERY: { label: "সাপ্তাহিক লাভ পুনরুদ্ধার", meaning: "গত ৭ দিনের লাভ সাপ্তাহিক সর্বনিম্ন লক্ষ্যের নিচে, তাই প্লেয়ারের জয় কমিয়ে লাভ ফেরানো হচ্ছে।", tone: "warning" },
  ANTI_PROFIT_EXIT_BLOCKED: { label: "লাভে থাকা প্লেয়ারের জয় আটকানো", meaning: "এই রাউন্ডে এমন প্লেয়ার আছে যে আজীবন হিসেবে লাভে আছে; তার বেছে নেওয়া অপশন জিতবে না।", tone: "warning" },
  GIVE_BACK_BOOST: { label: "হারানো প্লেয়ারকে কিছু ফেরত", meaning: "লক্ষ্যের চেয়ে বেশি লাভ হয়েছে বা প্লেয়াররা হারছে, তাই তাদের জেতার সুযোগ একটু বাড়ানো হচ্ছে।", tone: "info" },
  TARGET_60_40_ENFORCED: { label: "স্বাভাবিক লক্ষ্য অনুযায়ী", meaning: "সেট করা লাভ/ফেরতের লক্ষ্য ধরে রাখতে জেতার হার স্বয়ংক্রিয়ভাবে ঠিক করা হচ্ছে।", tone: "ok" },
  BALANCE_RTP: { label: "ব্যালেন্স সিস্টেম", meaning: "গেমের নিজস্ব odds-এ ফল হচ্ছে। মাসিক লাভের লক্ষ্য অনুযায়ী ফেরতের হার নিজে থেকে ঠিক হচ্ছে, সব গেম মিলিয়ে দৈনিক লস সীমা আর মাসের নিচের সীমার মধ্যে।", tone: "ok" },
  FAIR_RTP: { label: "ন্যায্য মোড", meaning: "গেমের নিজস্ব odds-এ ফল হচ্ছে, প্লেয়ারকে ফেরতের লক্ষ্য আর দৈনিক লস সীমার মধ্যে। কোনো প্লেয়ারকে আলাদা করে আটকানো হয় না।", tone: "ok" },
  NATURAL_BALANCED: { label: "স্বাভাবিক (কোনো আসল প্লেয়ার নেই)", meaning: "রাউন্ডে আসল প্লেয়ারের বেট নেই, তাই কোনো নিয়ন্ত্রণ লাগছে না।", tone: "ok" },
};

type FieldHelp = { label: string; help: string; unit?: string; min?: number; max?: number; step?: number };

/** Every house-profit setting, explained for a non-technical admin. */
export const PROFIT_FIELDS_BN: Record<keyof HouseProfitSettings, FieldHelp> = {
  target_house_profit_pct: { label: "কোম্পানির লাভের লক্ষ্য", unit: "%", min: 0, max: 100, step: 0.5, help: "মোট বেটের কত % কোম্পানি রাখবে। বাড়ালে কোম্পানির লাভ বাড়বে, প্লেয়ার কম জিতবে। এটা বদলালে নিচের “প্লেয়ারকে ফেরত” নিজে থেকেই বদলাবে।" },
  target_player_rtp_pct: { label: "প্লেয়ারকে ফেরতের লক্ষ্য (RTP)", unit: "%", min: 0, max: 100, step: 0.5, help: "মোট বেটের কত % প্লেয়ারদের জয় হিসেবে ফেরত যাবে। দুটো মিলে সবসময় ১০০% হতে হবে।" },
  max_daily_loss_coins: { label: "দৈনিক সর্বোচ্চ লস", unit: "কয়েন", min: 1, step: 1000, help: "একদিনে কোম্পানি সর্বোচ্চ কত কয়েন হারাতে রাজি। এই সীমা ছুঁলে সেদিন আর কোনো প্লেয়ার জিতবে না (জরুরি ব্রেক)। রাউন্ডপ্রতি পেআউট সীমাও এখান থেকে হিসাব হয়।" },
  give_back_lost_pct: { label: "হারানো প্লেয়ারকে বাড়তি ফেরত", unit: "%", min: 0, max: 50, step: 0.5, help: "যে প্লেয়ার হারছে, তাকে ধরে রাখতে ফেরতের লক্ষ্যের সাথে কত % বাড়তি সুযোগ যোগ হবে।" },
  give_back_window_days: { label: "হার-জিত হিসাবের সময়কাল", unit: "দিন", min: 1, max: 90, step: 1, help: "“প্লেয়ার হারছে কিনা” বোঝার জন্য শেষ কত দিনের হিসাব দেখা হবে।" },
  big_wins_mode: { label: "বড় জয়ের মোড", help: "জ্যাকপট আর বড় জয় কতটা ঘন ঘন হবে। সাবধানী = অর্ধেক, স্বাভাবিক = যেমন আছে, উদার = দ্বিগুণ।" },
  weekly_guarantee_enabled: { label: "সাপ্তাহিক লাভের গ্যারান্টি", help: "চালু থাকলে গত ৭ দিনের লাভ নিচের সর্বনিম্ন সীমার নিচে নামলে প্লেয়ারের জয় কমিয়ে লাভ ফেরানো হয়।" },
  min_weekly_profit_pct: { label: "সাপ্তাহিক সর্বনিম্ন লাভ", unit: "%", min: 0, max: 100, step: 0.5, help: "গত ৭ দিনে মোট বেটের অন্তত কত % কোম্পানির লাভ থাকতে হবে।" },
  anti_profit_exit_enabled: { label: "লাভে থাকা প্লেয়ারের জয় আটকানো", help: "চালু থাকলে যে প্লেয়ার আজীবন হিসেবে লাভে আছে, তার বেছে নেওয়া অপশন জিততে দেওয়া হয় না।" },
  round_payout_cap_pct_of_daily_loss: { label: "এক রাউন্ডে সর্বোচ্চ পেআউট", unit: "% (দৈনিক লস সীমার)", min: 0.01, max: 100, step: 0.5, help: "এক রাউন্ডে আসল প্লেয়াররা মোট সর্বোচ্চ কত জিততে পারবে, দৈনিক সর্বোচ্চ লসের % হিসেবে। যেমন ১০% ও ৩০ লাখ সীমা = এক রাউন্ডে সর্বোচ্চ ৩ লাখ।" },
  weekly_recovery_payout_cap_pct: { label: "পুনরুদ্ধারের সময় সর্বোচ্চ পেআউট", unit: "% (রাউন্ডের বেটের)", min: 0, max: 100, step: 1, help: "সাপ্তাহিক লাভ ফেরানোর সময় এক রাউন্ডে প্লেয়াররা সর্বোচ্চ কত ফেরত পাবে, সেই রাউন্ডের মোট বেটের % হিসেবে।" },
  weekly_min_wagered_coins: { label: "সাপ্তাহিক গ্যারান্টি শুরুর ন্যূনতম বেট", unit: "কয়েন", min: 0, step: 10000, help: "গত ৭ দিনে অন্তত এত কয়েন বেট না হলে সাপ্তাহিক গ্যারান্টি চালু হবে না (অল্প ডেটায় ভুল সিদ্ধান্ত এড়াতে)।" },
  rtp_floor_pct: { label: "স্বাভাবিক সময়ে সর্বনিম্ন ফেরত", unit: "%", min: 0, max: 100, step: 1, help: "স্বয়ংক্রিয় সমন্বয় করলেও প্লেয়ারকে ফেরত এর নিচে নামবে না।" },
  rtp_ceiling_pct: { label: "স্বাভাবিক সময়ে সর্বোচ্চ ফেরত", unit: "%", min: 0, max: 100, step: 1, help: "স্বয়ংক্রিয় সমন্বয় করলেও প্লেয়ারকে ফেরত এর উপরে উঠবে না।" },
  outcome_mode: { label: "ফল ঠিক করার মোড", help: "ন্যায্য: প্রতিটি রাউন্ড গেমের নিজস্ব odds-এ হয়, সবাই সমান সুযোগ পায়; শুধু নিচের দুটো মান দিয়ে নিয়ন্ত্রণ হয়। পুরনো: আগের প্লেয়ার-ভিত্তিক লাভ নিয়ন্ত্রণ (উন্নত সেটিং সহ)।" },
  give_back_rtp_ceiling_pct: { label: "ফেরত মোডে সর্বোচ্চ ফেরত", unit: "%", min: 0, max: 100, step: 1, help: "হারানো প্লেয়ারকে ফেরত দেওয়ার সময়ও প্লেয়ারকে ফেরত এর উপরে উঠবে না।" },
};

export const PROFIT_FIELD_GROUPS: Array<{ title: string; description: string; fields: Array<keyof HouseProfitSettings> }> = [
  { title: "মূল লক্ষ্য", description: "কোম্পানি কতটা রাখবে আর প্লেয়ার কতটা ফেরত পাবে।", fields: ["outcome_mode", "target_house_profit_pct", "target_player_rtp_pct"] },
  { title: "লস থেকে সুরক্ষা", description: "কোম্পানি যাতে বড় লসে না পড়ে।", fields: ["max_daily_loss_coins", "round_payout_cap_pct_of_daily_loss", "big_wins_mode"] },
  { title: "সাপ্তাহিক গ্যারান্টি", description: "পুরো সপ্তাহ মিলিয়ে লাভ ধরে রাখা।", fields: ["weekly_guarantee_enabled", "min_weekly_profit_pct", "weekly_min_wagered_coins", "weekly_recovery_payout_cap_pct"] },
  { title: "প্লেয়ার ধরে রাখা", description: "হারানো প্লেয়ারকে কিছু ফেরত দিয়ে খেলায় রাখা।", fields: ["give_back_lost_pct", "give_back_window_days", "give_back_rtp_ceiling_pct"] },
  { title: "স্বয়ংক্রিয় সমন্বয়ের সীমা", description: "সিস্টেম নিজে থেকে কতটা ওঠানামা করতে পারবে।", fields: ["rtp_floor_pct", "rtp_ceiling_pct"] },
  { title: "বিশেষ নিয়ম", description: "সতর্কতার সাথে ব্যবহার করুন।", fields: ["anti_profit_exit_enabled"] },
];

export const OUTCOME_MODE_OPTIONS_BN = [
  { value: "fair", label: "ন্যায্য (সুপারিশকৃত)" },
  { value: "steered", label: "পুরনো নিয়ন্ত্রণ" },
] as const;

/** Settings the fair mode reads. Everything else only tunes the old engine. */
export const FAIR_MODE_FIELDS: Array<keyof HouseProfitSettings> = [
  "outcome_mode", "target_house_profit_pct", "target_player_rtp_pct", "max_daily_loss_coins", "big_wins_mode", "round_payout_cap_pct_of_daily_loss",
];

export const BIG_WINS_OPTIONS_BN = [
  { value: "careful", label: "সাবধানী (বড় জয় অর্ধেক)" },
  { value: "balanced", label: "স্বাভাবিক" },
  { value: "open", label: "উদার (বড় জয় দ্বিগুণ)" },
] as const;

/** Same rules the backend enforces, so mistakes show before submitting. */
export const validateProfitSettings = (value: HouseProfitSettings): Partial<Record<keyof HouseProfitSettings, string>> => {
  const errors: Partial<Record<keyof HouseProfitSettings, string>> = {};
  for (const [key, meta] of Object.entries(PROFIT_FIELDS_BN) as Array<[keyof HouseProfitSettings, FieldHelp]>) {
    const raw = value[key];
    if (typeof raw === "boolean" || key === "big_wins_mode" || key === "outcome_mode") continue;
    if (typeof raw === "string") {
      if (!/^\d+$/.test(raw.trim())) { errors[key] = "শুধু পূর্ণ সংখ্যা দিন (দশমিক বা কমা ছাড়া)।"; continue; }
      if (meta.min !== undefined && BigInt(raw) < BigInt(Math.ceil(meta.min))) errors[key] = `কমপক্ষে ${meta.min.toLocaleString("bn-BD")} দিন।`;
      continue;
    }
    if (!Number.isFinite(raw)) { errors[key] = "একটি সংখ্যা দিন।"; continue; }
    if (meta.min !== undefined && raw < meta.min) errors[key] = `${meta.min.toLocaleString("bn-BD")}-এর কম হতে পারবে না।`;
    else if (meta.max !== undefined && raw > meta.max) errors[key] = `${meta.max.toLocaleString("bn-BD")}-এর বেশি হতে পারবে না।`;
    if (key === "give_back_window_days" && !Number.isInteger(raw)) errors[key] = "পূর্ণ দিন দিন।";
  }
  if (Math.abs(value.target_house_profit_pct + value.target_player_rtp_pct - 100) > 0.01) {
    errors.target_player_rtp_pct = "কোম্পানির লাভ + প্লেয়ারকে ফেরত মিলে ১০০% হতে হবে।";
  }
  if (value.outcome_mode === "fair") {
    // Fair mode ignores the old engine's limits; only the return target needs a sane range.
    if (!errors.target_player_rtp_pct && (value.target_player_rtp_pct < 50 || value.target_player_rtp_pct > 100)) {
      errors.target_player_rtp_pct = "ন্যায্য মোডে প্লেয়ারকে ফেরত ৫০% থেকে ১০০%-এর মধ্যে রাখুন।";
    }
    return errors;
  }
  if (value.rtp_floor_pct > value.rtp_ceiling_pct) errors.rtp_floor_pct = "সর্বনিম্ন ফেরত সর্বোচ্চ ফেরতের চেয়ে বেশি হতে পারবে না।";
  if (value.give_back_rtp_ceiling_pct < value.target_player_rtp_pct) errors.give_back_rtp_ceiling_pct = "এটি প্লেয়ারকে ফেরতের লক্ষ্যের চেয়ে কম হতে পারবে না।";
  return errors;
};

export const BOT_FIELDS_BN: Record<keyof BotPolicySettings, FieldHelp> = {
  enabled: { label: "বট ও লাভ নিয়ন্ত্রণ চালু", help: "বন্ধ করলে এই গেমে বট আসবে না এবং লাভ নিয়ন্ত্রণও কাজ করবে না — ফলাফল পুরোপুরি র‍্যান্ডম হবে।" },
  target_human_win_rate: { label: "প্লেয়ারের জয়ের হার (শুধু নিয়ন্ত্রণ বন্ধ থাকলে)", min: 0, max: 1, step: 0.005, help: "লাভ নিয়ন্ত্রণ চালু থাকলে এটি ব্যবহার হয় না; তখন উপরের লাভের লক্ষ্য থেকে হার ঠিক হয়। ০.০১৫ = ১.৫%।" },
  min_bots_per_round: { label: "রাউন্ডে সর্বনিম্ন বট", min: 0, max: 50, step: 1, help: "টেবিল ফাঁকা না দেখাতে প্রতি রাউন্ডে অন্তত কয়টি বট বেট করবে।" },
  max_bots_per_round: { label: "রাউন্ডে সর্বোচ্চ বট", min: 0, max: 50, step: 1, help: "আসল প্লেয়ার ঢুকলে সর্বোচ্চ কয়টি বট থাকবে।" },
  min_human_bets_before_bias: { label: "নিয়ন্ত্রণ শুরুর জন্য ন্যূনতম প্লেয়ার বেট", min: 1, max: 100, step: 1, help: "রাউন্ডে অন্তত এতগুলো আসল বেট হলে তবেই লাভ নিয়ন্ত্রণ কাজ করবে।" },
  max_human_payout_per_round: { label: "রাউন্ডে প্লেয়ারদের সর্বোচ্চ জয়", unit: "কয়েন", min: 1, step: 1000, help: "এক রাউন্ডে আসল প্লেয়াররা মিলে সর্বোচ্চ কত কয়েন জিততে পারবে।" },
  win_streak_trigger: { label: "টানা জয়ের সীমা", min: 1, max: 100, step: 1, help: "কেউ টানা এতবার জিতলে তাকে কিছু রাউন্ডের জন্য “কুলিং”-এ রাখা হয় (জিতবে না)।" },
  cooling_rounds_after_streak: { label: "টানা জয়ের পর কুলিং", unit: "রাউন্ড", min: 0, max: 10000, step: 1, help: "টানা জয়ের পর কত রাউন্ড সেই প্লেয়ার জিতবে না।" },
  cooling_rounds_after_big_win: { label: "বড় জয়ের পর কুলিং", unit: "রাউন্ড", min: 0, max: 10000, step: 1, help: "বড় জয়ের পর কত রাউন্ড সেই প্লেয়ার জিতবে না।" },
  cooling_rounds_after_jackpot: { label: "জ্যাকপটের পর কুলিং", unit: "রাউন্ড", min: 0, max: 10000, step: 1, help: "জ্যাকপট জেতার পর কত রাউন্ড সেই প্লেয়ার জিতবে না।" },
  jackpot_cooldown_rounds: { label: "জ্যাকপট লক", unit: "রাউন্ড", min: 0, max: 100000, step: 1, help: "জ্যাকপট জেতার পর কত রাউন্ড সে আবার জ্যাকপট পাবে না।" },
  jackpot_multiplier_threshold: { label: "জ্যাকপট ধরা হবে যত গুণ থেকে", unit: "গুণ", min: 2, max: 1000, step: 1, help: "এত গুণ বা বেশি পেআউটকে জ্যাকপট ধরা হয়।" },
  high_jackpot_allow_rate: { label: "বড় জ্যাকপটের সম্ভাবনা (৪৫x+)", min: 0, max: 1, step: 0.0005, help: "০.০০৩ = প্রতি হাজারে প্রায় ৩ বার।" },
  mid_jackpot_allow_rate: { label: "মাঝারি জ্যাকপটের সম্ভাবনা", min: 0, max: 1, step: 0.0005, help: "০.০০৪ = প্রতি হাজারে প্রায় ৪ বার।" },
};

export const formatCoinsBn = (value: string | number | bigint | null | undefined): string => {
  if (value === null || value === undefined || value === "") return "—";
  try {
    return BigInt(value).toLocaleString("bn-BD");
  } catch {
    return String(value);
  }
};

export const formatPctBn = (value: number | null | undefined, digits = 1): string =>
  value === null || value === undefined || !Number.isFinite(value) ? "—" : `${value.toLocaleString("bn-BD", { maximumFractionDigits: digits })}%`;

export const formatDateTimeBn = (value: string | null | undefined): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(date);
};
