"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { CASINO_CHIP_THEMES, chipThemeFromList, type ChipTheme } from "@/lib/chip-themes";

type ChipPalette = { amounts: readonly string[]; palette: readonly ChipTheme[] };

const ChipPaletteContext = createContext<ChipPalette>({ amounts: [], palette: CASINO_CHIP_THEMES });

/**
 * Gives bet coins on the board (landings, bettor avatars) the same colour as
 * the matching chip in this game's tray.
 */
export function ChipPaletteProvider({
  chips,
  palette = CASINO_CHIP_THEMES,
  children,
}: {
  chips: ReadonlyArray<{ amount: string }>;
  palette?: readonly ChipTheme[];
  children: ReactNode;
}) {
  const key = chips.map((chip) => chip.amount).join(",");
  const value = useMemo<ChipPalette>(
    () => ({ amounts: key ? key.split(",") : [], palette }),
    [key, palette],
  );
  return <ChipPaletteContext.Provider value={value}>{children}</ChipPaletteContext.Provider>;
}

/** Colour lookup for a bet amount, matched to the current game's chip tray. */
export function useChipTheme() {
  const { amounts, palette } = useContext(ChipPaletteContext);
  return useCallback(
    (amount: string | number | bigint | null | undefined, fallbackIndex = 0) =>
      chipThemeFromList(amount, amounts, palette, fallbackIndex),
    [amounts, palette],
  );
}
