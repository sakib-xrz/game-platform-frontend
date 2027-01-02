import { cleanDisplayName, playerDisplayName } from "@/lib/player-display";

export type Participant = {
  user_id: string;
  round_id?: string | null;
  display_name?: string | null;
  total_amount?: string | null;
};

export type PlayerOwnBet = {
  round_id: string;
  amount: string;
};

export type RoundParticipantEntry = {
  id: string;
  name: string;
  isCurrentUser: boolean;
  totalAmount: string;
};

function parseAmount(value?: string | null): bigint {
  if (!value) return 0n;
  try {
    const parsed = BigInt(value);
    return parsed > 0n ? parsed : 0n;
  } catch {
    return 0n;
  }
}

export function roundParticipants(
  bets: readonly Participant[],
  options?: {
    roundId?: string | null;
    currentUserId?: string | null;
    currentUserName?: string | null;
    myBets?: readonly PlayerOwnBet[];
  },
): { count: number; players: RoundParticipantEntry[] } {
  const roundId = options?.roundId?.trim() || "";
  const currentUserId = options?.currentUserId?.trim() || "";
  const preferredCurrentName = cleanDisplayName(options?.currentUserName);

  const grouped = new Map<string, { display_name: string; amount: bigint }>();
  for (const { user_id, round_id, display_name, total_amount } of bets) {
    const id = user_id?.trim();
    if (!id) continue;
    if (roundId && round_id && round_id !== roundId) continue;
    const cleaned = cleanDisplayName(display_name);
    const amount = parseAmount(total_amount);
    const existing = grouped.get(id);
    if (existing) {
      if (cleaned) existing.display_name = cleaned;
      existing.amount += amount;
    } else {
      grouped.set(id, { display_name: cleaned, amount });
    }
  }

  // Include the current player's accepted bets immediately even before the
  // public table broadcast arrives, keeping badge count and list rows identical.
  if (currentUserId && options?.myBets?.length) {
    let ownTotal = 0n;
    let hasOwnRoundBet = false;
    for (const bet of options.myBets) {
      if (roundId && bet.round_id !== roundId) continue;
      hasOwnRoundBet = true;
      ownTotal += parseAmount(bet.amount);
    }
    if (hasOwnRoundBet) {
      const existing = grouped.get(currentUserId);
      if (existing) {
        if (ownTotal > existing.amount) existing.amount = ownTotal;
      } else {
        grouped.set(currentUserId, {
          display_name: preferredCurrentName,
          amount: ownTotal,
        });
      }
    }
  }

  const players: RoundParticipantEntry[] = [];
  for (const [id, entry] of grouped) {
    const isCurrentUser = Boolean(currentUserId && id === currentUserId);
    const resolvedName =
      (isCurrentUser && preferredCurrentName)
      || entry.display_name
      || playerDisplayName({ user_id: id, display_name: null });
    players.push({
      id,
      name: resolvedName,
      isCurrentUser,
      totalAmount: entry.amount.toString(),
    });
  }

  return { count: players.length, players };
}
