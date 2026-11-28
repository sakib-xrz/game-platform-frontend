import { describe, expect, it } from "vitest";
import { formatCoins, formatCoinsShort, formatDateTime, formatPct, formatRelative, moneyTone } from "./admin-format";

describe("admin-format", () => {
  it("formats full coins with lakh grouping and English digits", () => {
    expect(formatCoins(125000)).toBe("1,25,000");
    expect(formatCoins("-46822350")).toBe("-4,68,22,350");
    expect(formatCoins(null)).toBe("—");
  });

  it("shortens with Bangla units, keeping the sign", () => {
    expect(formatCoinsShort(46_822_350)).toBe("4.68 কোটি");
    expect(formatCoinsShort(-46_822_350)).toBe("-4.68 কোটি");
    expect(formatCoinsShort(1_250_000)).toBe("12.5 লাখ");
    expect(formatCoinsShort(2_500)).toBe("2.5 হাজার");
    expect(formatCoinsShort(300_000)).toBe("3 লাখ");
    expect(formatCoinsShort(950)).toBe("950");
  });

  it("formats percentages and money tone", () => {
    expect(formatPct(41.256)).toBe("41.3%");
    expect(moneyTone("-1")).toBe("loss");
    expect(moneyTone(5)).toBe("profit");
    expect(moneyTone(0)).toBe("zero");
  });

  it("uses Dhaka time with English digits", () => {
    const text = formatDateTime("2026-11-27T18:30:00Z");
    expect(text).toMatch(/28/);
    expect(text).not.toMatch(/[০-৯]/);
  });

  it("describes relative time in Bangla", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    expect(formatRelative("2026-11-28T11:59:50Z", now)).toBe("এইমাত্র");
    expect(formatRelative("2026-11-28T11:55:00Z", now)).toBe("5 মিনিট আগে");
    expect(formatRelative("2026-11-28T09:00:00Z", now)).toBe("3 ঘণ্টা আগে");
  });
});
