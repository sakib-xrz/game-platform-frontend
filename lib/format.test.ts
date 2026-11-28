import { describe, expect, it } from "vitest";
import { formatCompactAmount } from "./format";

describe("formatCompactAmount", () => {
  it("shortens large positive amounts", () => {
    expect(formatCompactAmount(41_500_000)).toBe("41.5M");
    expect(formatCompactAmount(10_900)).toBe("10.9K");
  });

  it("shortens losses too instead of printing the full number", () => {
    expect(formatCompactAmount(-46_822_350)).toBe("-46.8M");
    expect(formatCompactAmount("-20000000")).toBe("-20M");
    expect(formatCompactAmount(-950)).toBe("-950");
  });
});
