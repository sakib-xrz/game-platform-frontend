import type { PublicBetAggregate, PublicBetPlacedEvent, TeenPattiSnapshot } from "@/types/teen-patti";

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

// Keep bot-inclusive absolute totals and process out-of-order events in one
// pass. Never mutate a snapshot already handed to React.
export function applyTableBatch(
  snapshot: TeenPattiSnapshot | null,
  events: PublicBetPlacedEvent[],
  invalid: (reason: string) => void,
) {
  const currentRound = snapshot?.round;
  if (!snapshot || !currentRound || !events.length) return snapshot;
  const options = new Set(currentRound.options.map(option => option.id));
  const bettors = new Map<string, PublicBetAggregate>();
  for (const b of currentRound.bettors ?? []) bettors.set(`${b.option_id}:${b.user_id}`, b);
  const pots = new Map((currentRound.option_pot_totals ?? []).map(row => [row.option_id, row]));
  let player = snapshot.player;
  let players = currentRound.player_count;
  let count = currentRound.round_bet_count;
  let changed = false;
  for (const payload of events) {
    if (payload.round_id !== currentRound.id) continue;
    if (
      !Number.isSafeInteger(currentRound.round_bet_count)
      || currentRound.round_bet_count < 0
      || !Number.isSafeInteger(payload.round_bet_count)
      || payload.round_bet_count < 1
    ) {
      invalid("socket-public-bet-invalid-watermark");
      continue;
    }
    const amount = parseCoinAmount(payload.amount);
    const userTotal = parseCoinAmount(payload.user_total_amount);
    const optionTotal = parseCoinAmount(payload.option_total_amount);
    const acceptedAt = new Date(payload.accepted_at).getTime();
    const firstBetAt = new Date(payload.first_bet_at).getTime();
    const lastBetAt = new Date(payload.last_bet_at).getTime();
    const optionExists = options.has(payload.option_id);
    if (
      !payload.bet_id
      || !payload.user_id
      || !optionExists
      || amount === null
      || amount === 0n
      || userTotal === null
      || userTotal < amount
      || optionTotal === null
      || optionTotal < amount
      || optionTotal < userTotal
      || !Number.isSafeInteger(payload.bet_count)
      || payload.bet_count < 1
      || !Number.isSafeInteger(payload.player_count)
      || payload.player_count < 1
      || !Number.isFinite(acceptedAt)
      || !Number.isFinite(firstBetAt)
      || !Number.isFinite(lastBetAt)
      || firstBetAt > lastBetAt
    ) {
      invalid("socket-public-bet-invalid");
      continue;
    }

    const key = `${payload.option_id}:${payload.user_id}`;
    const previous = bettors.get(key);
    if (previous && (payload.bet_count <= previous.bet_count || lastBetAt < Date.parse(previous.last_bet_at))) {
      continue;
    }
    const mine = player.user_id === payload.user_id;
    const identity = previous ?? (mine ? player : null);
    bettors.set(key, {
      round_id: payload.round_id,
      option_id: payload.option_id,
      user_id: payload.user_id,
      display_name: payload.display_name ?? identity?.display_name ?? null,
      avatar_url: payload.avatar_url ?? identity?.avatar_url ?? null,
      total_amount: payload.user_total_amount,
      bet_count: payload.bet_count,
      first_bet_at: payload.first_bet_at,
      last_bet_at: payload.last_bet_at,
    });
    const pot = pots.get(payload.option_id);
    if (!pot || optionTotal > (parseCoinAmount(pot.total_amount) ?? 0n)) {
      pots.set(payload.option_id, { option_id: payload.option_id, total_amount: payload.option_total_amount });
    }
    if (mine) {
      player = {
        ...player,
        display_name: payload.display_name ?? player.display_name,
        avatar_url: payload.avatar_url ?? player.avatar_url,
      };
    }
    players = Math.max(players, payload.player_count);
    count = Math.max(count, payload.round_bet_count);
    changed = true;
  }
  if (!changed) return snapshot;
  return {
    ...snapshot, player,
    round: {
      ...currentRound,
      bettors: Array.from(bettors.values()),
      option_pot_totals: Array.from(pots.values()),
      player_count: players,
      round_bet_count: count,
    },
  };
}
