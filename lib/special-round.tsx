"use client";

import type { ReactNode } from "react";
import { multiplyRational } from "@/lib/format";
import type {
  PlayerBet,
  PublicOption,
  RoundResult,
  SpecialResult,
} from "@/types/greedy";

/**
 * Special rounds (Greedy Salad/Pizza, Monk Wheel FRUITS/JACKPOT). The server
 * decides them; the client only shows which corner the draw landed on and
 * which options won. Every bet in the winning group pays its own multiplier.
 */
export type SpecialGameKind = "greedy" | "greedy-classic";

type SpecialPresentation = { label: string; emoji: string; art?: string };

const PRESENTATION: Record<SpecialGameKind, Record<string, SpecialPresentation>> = {
  greedy: {
    SALAD: { label: "Salad", emoji: "🥗" },
    PIZZA: { label: "Pizza", emoji: "🍕" },
  },
  "greedy-classic": {
    FRUITS: { label: "FRUITS", emoji: "🍌", art: "/assets/greedy-classic/salad.webp" },
    JACKPOT: { label: "JACKPOT", emoji: "👑", art: "/assets/greedy-classic/pizza.webp" },
  },
};

export function specialPresentation(game: SpecialGameKind, special: Pick<SpecialResult, "type" | "label">): SpecialPresentation {
  return PRESENTATION[game][special.type] ?? { label: special.label || special.type, emoji: "⭐" };
}

/** The result's special info, if it is a special round. */
export function resultSpecial(result: Pick<RoundResult, "special"> | null | undefined): SpecialResult | null {
  return result?.special ?? null;
}

/** Ids of every winning option: the group of a special round, else the single winner. */
export function winningOptionIds(result: Pick<RoundResult, "special" | "winning_option"> | null | undefined): Set<string> {
  if (!result) return new Set();
  if (result.special) return new Set(result.special.winning_option_ids);
  return result.winning_option ? new Set([result.winning_option.id]) : new Set();
}

/**
 * This player's total gross payout for a round: each winning bet at its own
 * option's multiplier (aggregated per option, like the server).
 */
export function playerRoundPayout(
  bets: Array<Pick<PlayerBet, "amount" | "option">>,
  result: Pick<RoundResult, "special" | "winning_option"> | null | undefined,
): { stake: bigint; winningStake: bigint; payout: bigint } {
  const stake = bets.reduce((sum, bet) => sum + BigInt(bet.amount), 0n);
  const winners = winningOptionIds(result);
  const byOption = new Map<string, { option: PublicOption; stake: bigint }>();
  for (const bet of bets) {
    if (!winners.has(bet.option.id)) continue;
    const entry = byOption.get(bet.option.id) ?? { option: bet.option, stake: 0n };
    entry.stake += BigInt(bet.amount);
    byOption.set(bet.option.id, entry);
  }
  let winningStake = 0n;
  let payout = 0n;
  for (const { option, stake: optionStake } of byOption.values()) {
    winningStake += optionStake;
    payout += BigInt(multiplyRational(optionStake.toString(), option.payout_numerator, option.payout_denominator));
  }
  return { stake, winningStake, payout };
}

/** Draw-highlight index of a corner label: options are 0..count-1, corners follow. */
export function specialCornerIndex(optionCount: number, side: "left" | "right"): number {
  return optionCount + (side === "right" ? 1 : 0);
}

export function SpecialArtwork({
  game,
  special,
  className = "",
}: {
  game: SpecialGameKind;
  special: Pick<SpecialResult, "type" | "label">;
  className?: string;
}): ReactNode {
  const presentation = specialPresentation(game, special);
  if (presentation.art) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={presentation.art} alt="" aria-hidden="true" className={className} draggable={false} />;
  }
  return (
    <span className={className} role="img" aria-label={presentation.label}>
      {presentation.emoji}
    </span>
  );
}
