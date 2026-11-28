/**
 * Number, money and time formatting for the admin console.
 *
 * Words are Bangla, digits are English (owner decision). Full amounts use the
 * lakh grouping people in Bangladesh read naturally (1,25,000); short amounts
 * use হাজার / লাখ / কোটি instead of K / M / B.
 */

type Numeric = string | number | bigint | null | undefined;

const TIMEZONE = "Asia/Dhaka";

const toBigInt = (value: Numeric): bigint | null => {
  if (value === null || value === undefined || value === "") return null;
  try {
    if (typeof value === "number") return BigInt(Math.round(value));
    return BigInt(value);
  } catch {
    return null;
  }
};

const LAKH_GROUPING = new Intl.NumberFormat("en-IN");

/** 125000 -> "1,25,000"; -5000 -> "-5,000". */
export const formatCoins = (value: Numeric): string => {
  const amount = toBigInt(value);
  if (amount === null) return "—";
  return LAKH_GROUPING.format(amount);
};

const UNITS: Array<[bigint, string]> = [
  [10_000_000n, "কোটি"],
  [100_000n, "লাখ"],
  [1_000n, "হাজার"],
];

/** Shortened with Bangla units: 46822350 -> "4.68 কোটি", -2500 -> "-2.5 হাজার". */
export const formatCoinsShort = (value: Numeric): string => {
  const amount = toBigInt(value);
  if (amount === null) return "—";
  if (amount < 0n) return `-${formatCoinsShort(-amount)}`;
  for (const [size, unit] of UNITS) {
    if (amount >= size) {
      // Two decimals for কোটি/লাখ, one for হাজার; trailing zeros dropped.
      const decimals = size === 1_000n ? 1 : 2;
      const scaled = Number((amount * 10n ** BigInt(decimals)) / size) / 10 ** decimals;
      return `${scaled.toFixed(decimals).replace(/\.?0+$/, "")} ${unit}`;
    }
  }
  return amount.toString();
};

/** 41.256 -> "41.3%". */
export const formatPct = (value: number | null | undefined, digits = 1): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(digits)).toLocaleString("en-US", { maximumFractionDigits: digits })}%`;
};

/** Plain count with grouping: 1234 -> "1,234". */
export const formatCount = (value: Numeric): string => formatCoins(value);

const DATE_TIME = new Intl.DateTimeFormat("bn-BD-u-nu-latn", {
  timeZone: TIMEZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const DATE_ONLY = new Intl.DateTimeFormat("bn-BD-u-nu-latn", {
  timeZone: TIMEZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const TIME_ONLY = new Intl.DateTimeFormat("bn-BD-u-nu-latn", {
  timeZone: TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
});

const toDate = (value: string | Date | null | undefined): Date | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "28 নভে, 2026, 5:30 PM" in Dhaka time. */
export const formatDateTime = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : "—";
};

export const formatDate = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? DATE_ONLY.format(date) : "—";
};

export const formatTime = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? TIME_ONLY.format(date) : "—";
};

/** "এইমাত্র", "5 মিনিট আগে", "3 ঘণ্টা আগে", "2 দিন আগে" (or "… পরে" for future). */
export const formatRelative = (value: string | Date | null | undefined, now: Date = new Date()): string => {
  const date = toDate(value);
  if (!date) return "—";
  const diff = now.getTime() - date.getTime();
  const future = diff < 0;
  const seconds = Math.abs(diff) / 1000;
  const suffix = future ? "পরে" : "আগে";
  if (seconds < 45) return "এইমাত্র";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} মিনিট ${suffix}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ঘণ্টা ${suffix}`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} দিন ${suffix}`;
  return formatDate(date);
};

/** Sign of a money value: profit, loss or neither. */
export const moneyTone = (value: Numeric): "profit" | "loss" | "zero" => {
  const amount = toBigInt(value);
  if (amount === null || amount === 0n) return "zero";
  return amount > 0n ? "profit" : "loss";
};
