import { formatCoins } from "@/lib/admin-format";
import { BOT_FIELDS_BN, PROFIT_FIELDS_BN } from "@/lib/house-profit-labels";
import type { BotPolicySettings, HouseProfitSettings, OutcomePlan, OutcomePlanDirection, OutcomePlanReminder, OutcomePlanRequest, PlayableGameCode, SuggestedChange } from "@/types/admin";

export const PLAN_GAMES: PlayableGameCode[] = ["greedy", "greedy-classic", "lucky-77", "teen-patti"];

/** Same limits as the backend (house-outcome-plan.validation.ts). */
export const PLAN_PCT_LIMITS: Record<OutcomePlanDirection, { min: number; max: number }> = {
  profit: { min: 0, max: 90 },
  loss: { min: 1, max: 30 },
};

export const UNTIL_STOPPED = "until_stopped";
export const PLAN_DURATIONS: Array<{ value: string; label: string; direction?: OutcomePlanDirection }> = [
  { value: UNTIL_STOPPED, label: "যতক্ষণ না আমি থামাই", direction: "profit" },
  { value: "1", label: "1 ঘণ্টা" },
  { value: "6", label: "6 ঘণ্টা" },
  { value: "12", label: "12 ঘণ্টা" },
  { value: "24", label: "1 দিন" },
  { value: "72", label: "3 দিন" },
  { value: "168", label: "7 দিন" },
];

const COINS = /^[1-9]\d{0,14}$/;

/** Equal shares that add up to exactly `total`; the first games get the remainder. */
export const splitBudget = (total: string, games: PlayableGameCode[]): Partial<Record<PlayableGameCode, string>> => {
  if (!games.length || !/^\d+$/.test(total)) return {};
  const count = BigInt(games.length);
  const share = BigInt(total) / count;
  const extra = Number(BigInt(total) % count);
  return Object.fromEntries(games.map((game, index) => [game, (share + (index < extra ? 1n : 0n)).toString()]));
};

export const sumCoins = (values: Array<string | null | undefined>): string =>
  values.reduce((sum, value) => sum + (value && /^\d+$/.test(value) ? BigInt(value) : 0n), 0n).toString();

export type PlanForm = {
  games: PlayableGameCode[];
  direction: OutcomePlanDirection;
  pct: string;
  duration: string;
  total: string;
  /** Per-game budgets once the admin edits them; null = equal shares of `total`. */
  custom: Partial<Record<PlayableGameCode, string>> | null;
};

export const planBudgets = (form: PlanForm): Partial<Record<PlayableGameCode, string>> =>
  form.custom ?? splitBudget(form.total, form.games);

export type PlanFormErrors = Partial<Record<"games" | "pct" | "duration" | "budget", string>>;

export const validatePlanForm = (form: PlanForm): PlanFormErrors => {
  const errors: PlanFormErrors = {};
  if (!form.games.length) errors.games = "কমপক্ষে একটা গেম বাছুন।";

  const { min, max } = PLAN_PCT_LIMITS[form.direction];
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(form.pct) || Number(form.pct) < min || Number(form.pct) > max) {
    errors.pct = `${min} থেকে ${max}-এর মধ্যে দিন (দশমিকের পর সর্বোচ্চ 2 ঘর)।`;
  }
  const duration = PLAN_DURATIONS.find((item) => item.value === form.duration);
  if (!duration || (duration.direction && duration.direction !== form.direction)) errors.duration = "কতক্ষণ চলবে বাছুন।";

  const budgets = planBudgets(form);
  const filled = form.games.map((game) => budgets[game] ?? "");
  const blank = filled.every((value) => value === "");
  if (blank ? form.direction === "loss" : filled.some((value) => !COINS.test(value))) {
    errors.budget = blank ? "লস প্ল্যানে বাজেট দিতেই হবে।" : "প্রতিটি গেমে কমপক্ষে 1 কয়েন বাজেট দিন।";
  }
  return errors;
};

/** The request for a valid form. */
export const buildPlanRequest = (form: PlanForm): OutcomePlanRequest => {
  const budgets = planBudgets(form);
  return {
    direction: form.direction,
    target_pct: Number(form.pct),
    duration_hours: form.duration === UNTIL_STOPPED ? null : Number(form.duration),
    games: form.games.map((game_code) => ({ game_code, loss_budget_coins: budgets[game_code] || null })),
  };
};

const tidy = (value: number) => Number(value.toFixed(2)).toString();

/** "100 coins bet → …" in plain words. */
export const explainPlan = (direction: OutcomePlanDirection, pct: number): string =>
  direction === "loss"
    ? `প্রতি 100 কয়েন বেটে প্লেয়াররা গড়ে ${tidy(100 + pct)} কয়েন ফেরত পাবে, কোম্পানির লস হবে ${tidy(pct)} কয়েন।`
    : pct === 0
      ? "প্রতি 100 কয়েন বেটে প্লেয়াররা গড়ে 100 কয়েনই ফেরত পাবে। কোম্পানির লাভ-লস প্রায় সমান থাকবে।"
      : `প্রতি 100 কয়েন বেটে প্লেয়াররা গড়ে ${tidy(100 - pct)} কয়েন ফেরত পাবে, কোম্পানির লাভ হবে ${tidy(pct)} কয়েন।`;

export const planTitle = (plan: Pick<OutcomePlan, "direction" | "target_pct">): string =>
  `${plan.direction === "loss" ? "লস" : "লাভ"} ${tidy(plan.target_pct)}%`;

/** Company result so far, e.g. "লাভ 8.2%" or "লস 3%". */
export const actualResult = (kept: number | null): string =>
  kept === null ? "এখনো বেট নেই" : `${kept < 0 ? "লস" : "লাভ"} ${tidy(Math.abs(kept))}%`;

export const PLAN_STATE_BN: Record<OutcomePlan["state"], string> = {
  scheduled: "শুরুর অপেক্ষায়",
  running: "চলছে",
  completed: "শেষ হয়েছে",
  stopped: "থামানো হয়েছে",
};
export const PLAN_END_REASON_BN: Record<NonNullable<OutcomePlan["end_reason"]>, string> = {
  time: "সময় শেষ",
  budget: "বাজেট প্রায় শেষ",
  admin: "অ্যাডমিন থামিয়েছেন",
};

export const REMINDER_LEVELS: Array<{ level: OutcomePlanReminder["level"]; title: string; hint: string }> = [
  { level: "blocker", title: "আগে ঠিক করুন", hint: "এগুলো ঠিক না করলে প্ল্যান চালু হবে না।" },
  { level: "warning", title: "দেখে নিন", hint: "চালু করা যাবে, তবে টার্গেটে পৌঁছাতে বাধা হতে পারে।" },
  { level: "handled", title: "প্ল্যান নিজে সামলাবে", hint: "প্ল্যান চলার সময় এসব নিয়ম কাজ করবে না। সেটিংস বদলাতে হবে না।" },
  { level: "after", title: "প্ল্যান শেষে কী হবে", hint: "প্ল্যান শেষ হলে বা থামালে এগুলো আবার কাজ করবে।" },
];

/** What a reminder means and what to do about it. */
export const reminderText = ({ code, values }: Pick<OutcomePlanReminder, "code" | "values">): { title: string; detail: string } => {
  const coins = (key: string) => `${formatCoins(String(values[key] ?? "0"))} কয়েন`;
  const pct = (key: string) => `${values[key] ?? 0}%`;
  switch (code) {
    case "WORKER_NOT_READY":
      return { title: "গেম চালানো worker-এ প্ল্যানের কোড পাওয়া যায়নি", detail: "যে সার্ভার এই গেম চালাচ্ছে, সেখানে পুরোনো কোড থাকতে পারে, অথবা worker বা Redis বন্ধ। এই অবস্থায় প্ল্যান আসল রাউন্ডে কাজ না-ও করতে পারে। প্রোডাকশন সার্ভারে নতুন কোড দিয়ে worker রিস্টার্ট করুন, তারপর আবার যাচাই করুন।" };
    case "BOT_POLICY_OFF":
      return { title: "বট পলিসি বন্ধ আছে", detail: "পলিসি বন্ধ থাকলে প্ল্যান চালু করা যায় না। এই গেমের বট পলিসি চালু করুন; এতে বটও আবার খেলতে পারে।" };
    case "PLAN_RUNNING":
      return { title: "এই গেমে আগে থেকেই প্ল্যান আছে", detail: "আগের প্ল্যান থামিয়ে নতুনটা চালু করুন। নতুন প্ল্যানের বাজেট শুরু থেকে গোনা হবে।" };
    case "UNSAFE_PAYOUTS":
      return { title: "গেমের মাল্টিপ্লায়ারে বাজেট রক্ষা করা যাবে না", detail: "প্লেয়াররা এমনভাবে বেট করতে পারে যে যেটাই জিতুক কোম্পানির লস হবে, অথবা গেমটির কোনো চালু config নেই। গেমের পেজ থেকে মাল্টিপ্লায়ার ঠিক করুন।" };
    case "DAILY_LIMIT_USED":
      return { title: "আজকের লস-সীমা শেষ", detail: `দৈনিক সীমা ${coins("limit")}। আজ এই গেমে আর নিট লস হতে দেওয়া হবে না। কাল পর্যন্ত অপেক্ষা করুন, অথবা ভেবেচিন্তে সীমা বাড়ান।` };
    case "ROUND_CAP_LOW":
      return { title: "এক রাউন্ডের পেআউট-সীমা কম", detail: `এক রাউন্ডে সব প্লেয়ার মিলে সর্বোচ্চ ${coins("cap")} পেতে পারে। কিন্তু কেউ সর্বোচ্চ বেট করলে সবচেয়ে ছোট মাল্টিপ্লায়ারেও ${coins("needed")} লাগে। বড় বেটের রাউন্ডে টার্গেট না-ও মিলতে পারে।${
        values.budget === undefined
          ? ""
          : ` তবে একা এমন একটা জয়েই কোম্পানির নিট লস ${coins("net_loss")}, আর এই গেমের বাজেট ${coins("budget")}। তাই সীমা বাড়ালেও প্ল্যানের শুরুতে বাজেটই এই জয় আটকাবে। এত বড় জয় না চাইলে সীমা বদলানোর দরকার নেই।`
      }` };
    case "DAILY_LIMIT_BELOW_BUDGET":
      return { title: "দৈনিক লস-সীমা বাজেটের চেয়ে কম", detail: `দৈনিক সীমা ${coins("limit")}, এই গেমের বাজেট ${coins("budget")}। দৈনিক সীমায় পৌঁছালে সেদিন আর নিট লস হবে না।` };
    case "WIN_TARGETS_ACTIVE":
      return { title: `${values.count ?? 0}টি প্লেয়ার উইন-টার্গেট চালু`, detail: `এই গেমে খাটে এমন টার্গেটে আরও ${coins("coins")} জেতানো বাকি। এগুলো প্ল্যানের আগে কাজ করে, তাই আসল % সরে যেতে পারে। তবে বাজেট ও লস-সীমা মানবে।` };
    case "WEEKLY_GUARANTEE":
      return { title: `সাপ্তাহিক গ্যারান্টি (কমপক্ষে ${pct("min_pct")} লাভ)`, detail: "এই গ্যারান্টি প্ল্যানের টার্গেটে বাধা দেবে না।" };
    case "RTP_LIMITS":
      return { title: `ফেরতের সীমা (${pct("floor")}–${pct("ceiling")})`, detail: "প্ল্যান এই সীমার বদলে নিজের টার্গেট মানবে।" };
    case "ANTI_PROFIT":
      return { title: "লাভে থাকা প্লেয়ারের জয় আটকানো", detail: "প্ল্যান চলার সময় এই কারণে কারও জয় আটকানো হবে না।" };
    case "GIVE_BACK":
      return { title: `হারানো প্লেয়ারকে বাড়তি ফেরত (${pct("pct")})`, detail: "প্ল্যানের টার্গেটের উপর এই বাড়তি ফেরত যোগ হবে না।" };
    case "COOLING_AND_JACKPOT":
      return { title: "কুলিং ও জ্যাকপট লক", detail: "ফল বাছাইয়ে এগুলো ধরা হবে না। রাউন্ডের পেআউট-সীমা ঠিকই কাজ করবে।" };
    case "AFTER_NORMAL_TARGET":
      return { title: `লাভের লক্ষ্য আবার ${pct("profit_pct")}`, detail: "গেম তার আগের সেটিংসে ফিরে যাবে।" };
    case "AFTER_RECOVERY":
      return { title: "Recovery মোড চালু হতে পারে", detail: `প্ল্যানের রাউন্ড বাদ দিয়েও শেষ 7 দিনের লাভ ${pct("kept_pct")}, গ্যারান্টি ${pct("min_pct")}। প্ল্যান শেষে হিসাব এমন থাকলে প্লেয়াররা খুব কম জিতবে। না চাইলে আগেই সাপ্তাহিক গ্যারান্টি বন্ধ করুন বা কমান।` };
    case "AFTER_ANTI_PROFIT":
      return { title: "লাভে থাকা প্লেয়ারের জয় আবার আটকাবে", detail: "প্ল্যানে জিতে যারা মোট হিসাবে লাভে থাকবে, পরে তাদের জয় আটকে যেতে পারে। না চাইলে নিয়মটি বন্ধ করুন।" };
    case "AFTER_GIVE_BACK":
      return { title: `হারানো প্লেয়ারকে বাড়তি ফেরত আবার চালু (${pct("pct")})`, detail: "যারা লসে আছে, তাদের জেতার সুযোগ আবার বাড়বে।" };
  }
};

const fieldMeta = (change: Pick<SuggestedChange, "target" | "field">) =>
  change.target === "house_profit" ? PROFIT_FIELDS_BN[change.field as keyof HouseProfitSettings] : BOT_FIELDS_BN[change.field as keyof BotPolicySettings];

export const SETTINGS_FORM_BN: Record<SuggestedChange["target"], string> = { house_profit: "লাভ-লসের নিয়ম", bot_policy: "বট পলিসি" };

/** Which form, and the exact field name shown in it. */
export const changeLabel = (change: Pick<SuggestedChange, "target" | "field">): { form: string; field: string } => ({
  form: SETTINGS_FORM_BN[change.target],
  field: fieldMeta(change)?.label ?? change.field,
});

export const formatChangeValue = (change: Pick<SuggestedChange, "target" | "field">, value: string | number | boolean): string => {
  if (typeof value === "boolean") return value ? "চালু" : "বন্ধ";
  if (typeof value === "string") return `${formatCoins(value)} কয়েন`;
  return `${value}${fieldMeta(change)?.unit?.startsWith("%") ? "%" : ""}`;
};

/** Does this form value resolve the reminder? Coins are compared as BigInt. */
export const meetsChange = ({ suggested, at_least }: SuggestedChange, value: unknown): boolean => {
  if (suggested === null || typeof value !== typeof suggested) return false;
  if (typeof suggested === "string") {
    if (!/^\d+$/.test(value as string)) return false;
    const [have, want] = [BigInt(value as string), BigInt(suggested)];
    return at_least ? have >= want : have === want;
  }
  if (typeof suggested === "number") return at_least ? (value as number) >= suggested : value === suggested;
  return value === suggested;
};

export type ReminderGroup = OutcomePlanReminder & { games: PlayableGameCode[] };

/** Joins reminders that say exactly the same thing for several games. */
export const groupReminders = (reminders: OutcomePlanReminder[]): ReminderGroup[] => {
  const groups = new Map<string, ReminderGroup>();
  for (const reminder of reminders) {
    const key = JSON.stringify([reminder.level, reminder.code, reminder.values, reminder.fix, reminder.changes ?? []]);
    const group = groups.get(key);
    if (group) group.games.push(reminder.game_code);
    else groups.set(key, { ...reminder, games: [reminder.game_code] });
  }
  return [...groups.values()];
};
