import { describe, expect, it } from "vitest";
import { CASINO_CHIP_THEMES, chipThemeFromList } from "@/lib/chip-themes";

const palette = CASINO_CHIP_THEMES;
const chips = ["1000", "3000", "5000", "10000", "20000", "50000"];

describe("chipThemeFromList", () => {
  it("gives a chip's bet the same colour as that chip in the tray", () => {
    chips.forEach((amount, index) => {
      expect(chipThemeFromList(amount, chips, palette)).toBe(palette[index]);
    });
  });

  it("colours a summed total like the largest chip it covers", () => {
    expect(chipThemeFromList("4000", chips, palette)).toBe(palette[1]);
    expect(chipThemeFromList("120000", chips, palette)).toBe(palette[5]);
  });

  it("uses the smallest chip for amounts below the list", () => {
    expect(chipThemeFromList("500", chips, palette)).toBe(palette[0]);
  });

  it("follows the game's own palette (Teen Patti)", () => {
    const tp = [
      { rim: "a", core: "a", ink: "a" },
      { rim: "b", core: "b", ink: "b" },
    ];
    expect(chipThemeFromList("500", ["100", "500"], tp)).toBe(tp[1]);
  });

  it("falls back to amount bands without a chip list", () => {
    expect(chipThemeFromList("500", [], palette)).toBe(palette[3]);
  });
});
