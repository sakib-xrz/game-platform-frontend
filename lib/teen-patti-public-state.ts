import type { PublicBetAggregate, TeenPattiSnapshot } from "@/types/teen-patti";

type Round = NonNullable<TeenPattiSnapshot["round"]>;

function parseCoinAmount(value: string): bigint | null {
  try {
    const parsed = BigInt(value);
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Snapshots list only real players' bets, while live `bet.placed` events carry
 * table-wide totals (house bots included). Within one round bets only ever
 * accumulate, so the public table state merges by keeping the larger of the
 * two views; otherwise every refresh would drop the bots' stakes from the pot.
 */
export function mergeRoundPublicState(
  previous: Round,
  next: Round,
): Pick<
  Round,
  "bettors" | "option_pot_totals" | "player_count" | "round_bet_count"
> {
  const keyOf = (bettor: PublicBetAggregate) =>
    `${bettor.round_id}|${bettor.option_id}|${bettor.user_id}`;
  const bettors = new Map<string, PublicBetAggregate>();
  for (const bettor of previous.bettors ?? []) {
    if (bettor.round_id === next.id) bettors.set(keyOf(bettor), bettor);
  }
  for (const bettor of next.bettors ?? []) {
    const known = bettors.get(keyOf(bettor));
    if (!known || bettor.bet_count >= known.bet_count) {
      bettors.set(keyOf(bettor), {
        ...bettor,
        display_name: bettor.display_name ?? known?.display_name ?? null,
        avatar_url: bettor.avatar_url ?? known?.avatar_url ?? null,
      });
    }
  }

  const pots = new Map<string, bigint>();
  for (const row of [...(previous.option_pot_totals ?? []), ...(next.option_pot_totals ?? [])]) {
    const amount = parseCoinAmount(row.total_amount);
    if (amount === null) continue;
    if (amount > (pots.get(row.option_id) ?? 0n)) pots.set(row.option_id, amount);
  }
  const mergedBettors = [...bettors.values()];
  for (const bettor of mergedBettors) {
    const optionTotal = mergedBettors
      .filter((row) => row.option_id === bettor.option_id)
      .reduce((sum, row) => sum + (parseCoinAmount(row.total_amount) ?? 0n), 0n);
    if (optionTotal > (pots.get(bettor.option_id) ?? 0n)) pots.set(bettor.option_id, optionTotal);
  }

  return {
    bettors: mergedBettors,
    option_pot_totals: [...pots.entries()].map(([option_id, total]) => ({
      option_id,
      total_amount: total.toString(),
    })),
    player_count: Math.max(
      previous.player_count ?? 0,
      next.player_count ?? 0,
      new Set(mergedBettors.map((row) => row.user_id)).size,
    ),
    round_bet_count: Math.max(previous.round_bet_count ?? 0, next.round_bet_count ?? 0),
  };
}
