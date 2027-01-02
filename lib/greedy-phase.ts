import { ApiError } from "@/lib/api";
import type {
  GreedySnapshot,
  PublicBetAggregate,
  PublicOption,
  RoundDrawingEvent,
  RoundLockedEvent,
  RoundResultEvent,
  RoundStatus,
  SnapshotRound,
} from "@/types/greedy";

export const ROUND_PHASE_RANK: Readonly<Record<string, number>> = Object.freeze({
  created: 0,
  betting_open: 1,
  betting_locked: 2,
  result_ready: 3,
  drawing: 4,
  result_revealed: 5,
  settling: 6,
  settled: 7,
  closed: 8,
  cancelled: 9,
});

export function getPhaseRank(
  status: RoundStatus | null | undefined,
  explicitSeq?: number | null,
): number {
  const fromStatus = status ? (ROUND_PHASE_RANK[status] ?? 0) : -1;
  if (typeof explicitSeq === "number" && Number.isFinite(explicitSeq)) {
    return Math.max(fromStatus, explicitSeq);
  }
  return fromStatus;
}

export function parseBigIntOrNull(value: string | number | bigint | null | undefined): bigint | null {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    return Number.isInteger(value) ? BigInt(value) : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) {
      try {
        return BigInt(trimmed);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function compareRoundNumbers(
  left: string | null | undefined,
  right: string | null | undefined,
): number | null {
  const l = parseBigIntOrNull(left);
  const r = parseBigIntOrNull(right);
  if (l === null || r === null) return null;
  return l > r ? 1 : l < r ? -1 : 0;
}

export function aggregateRecency(
  candidate: Pick<PublicBetAggregate, "bet_count" | "last_bet_at">,
  current: Pick<PublicBetAggregate, "bet_count" | "last_bet_at">,
): number {
  if (candidate.bet_count !== current.bet_count) {
    return candidate.bet_count - current.bet_count;
  }
  const candidateTime = new Date(candidate.last_bet_at).getTime();
  const currentTime = new Date(current.last_bet_at).getTime();
  if (Number.isFinite(candidateTime) && Number.isFinite(currentTime)) {
    return candidateTime - currentTime;
  }
  return candidate.last_bet_at.localeCompare(current.last_bet_at);
}

export function fresherAggregate(
  left: PublicBetAggregate,
  right: PublicBetAggregate,
): PublicBetAggregate {
  const newer = aggregateRecency(left, right) > 0 ? left : right;
  const other = newer === left ? right : left;
  return {
    ...newer,
    display_name: newer.display_name ?? other.display_name,
    avatar_url: newer.avatar_url ?? other.avatar_url,
  };
}

// Apply absolute totals from a socket packet once, preserving bettor order.
// Returning the old array for a stale packet also skips its React update.
export function mergeBettorBatch(current: PublicBetAggregate[], updates: PublicBetAggregate[]) {
  const index = new Map<string, number>();
  current.forEach((row, i) => index.set(`${row.option_id}:${row.user_id}`, i));
  let next = current;
  for (const row of updates) {
    const key = `${row.option_id}:${row.user_id}`;
    const i = index.get(key);
    const previous = i === undefined ? undefined : next[i];
    if (previous && aggregateRecency(row, previous) <= 0) continue;
    if (next === current) next = current.slice();
    if (i === undefined) {
      index.set(key, next.length);
      next.push(row);
    } else {
      next[i] = previous ? fresherAggregate(row, previous) : row;
    }
  }
  return next;
}

function mergeRoundBettors(
  older: PublicBetAggregate[],
  newer: PublicBetAggregate[],
): PublicBetAggregate[] {
  const merged = new Map<string, PublicBetAggregate>();
  for (const bettor of newer) {
    merged.set(`${bettor.option_id}:${bettor.user_id}`, bettor);
  }
  for (const bettor of older) {
    const key = `${bettor.option_id}:${bettor.user_id}`;
    const existing = merged.get(key);
    merged.set(key, existing ? fresherAggregate(bettor, existing) : bettor);
  }
  return Array.from(merged.values());
}

/**
 * Reconciles an incoming snapshot against the current client snapshot so that:
 * - round progression never goes backwards to an older round_number or already-closed roundId
 * - phase within a round is strictly monotonic (e.g. drawing never regresses to betting_locked)
 * - wallet version, my_bets, bettors, and daily_round_number are merged monotonically
 */
export function reconcileGreedySnapshot(params: {
  previous: GreedySnapshot | null;
  incoming: GreedySnapshot;
  highestRoundNumber: bigint | null;
  closedRoundIds?: ReadonlySet<string>;
}): {
  snapshot: GreedySnapshot;
  highestRoundNumber: bigint | null;
  roundChanged: boolean;
} {
  const { previous, incoming, closedRoundIds } = params;
  let highestRoundNumber = params.highestRoundNumber;

  const prevRoundNum = parseBigIntOrNull(previous?.round?.round_number);
  if (
    prevRoundNum !== null &&
    (highestRoundNumber === null || prevRoundNum > highestRoundNumber)
  ) {
    highestRoundNumber = prevRoundNum;
  }

  let wallet = incoming.wallet;
  if (
    previous?.wallet.id === incoming.wallet.id &&
    previous.wallet.version > incoming.wallet.version
  ) {
    wallet = previous.wallet;
  }

  const incomingRound = incoming.round;
  const incomingRoundNum = parseBigIntOrNull(incomingRound?.round_number);

  // Reject stale snapshot carrying an older round or a round already observed closed.
  const incomingIsOlderRound =
    Boolean(
      incomingRound &&
        ((closedRoundIds?.has(incomingRound.id) ?? false) ||
          (highestRoundNumber !== null &&
            incomingRoundNum !== null &&
            incomingRoundNum < highestRoundNumber) ||
          (previous?.round &&
            previous.round.id !== incomingRound.id &&
            prevRoundNum !== null &&
            incomingRoundNum !== null &&
            incomingRoundNum < prevRoundNum)),
    );

  if (incomingIsOlderRound && previous) {
    return {
      snapshot: {
        ...previous,
        server_time: incoming.server_time,
        wallet,
        betting_blocked: incoming.betting_blocked ?? previous.betting_blocked,
        recent_history:
          incoming.recent_history.length >= previous.recent_history.length
            ? incoming.recent_history
            : previous.recent_history,
      },
      highestRoundNumber,
      roundChanged: false,
    };
  }

  // Reject stale null-round snapshot if runtime revision went backwards while a round is active.
  if (!incomingRound && previous?.round) {
    const prevRevision = parseBigIntOrNull(previous.runtime.revision);
    const nextRevision = parseBigIntOrNull(incoming.runtime.revision);
    if (
      prevRevision !== null &&
      nextRevision !== null &&
      nextRevision < prevRevision &&
      !(closedRoundIds?.has(previous.round.id) ?? false)
    ) {
      return {
        snapshot: {
          ...previous,
          server_time: incoming.server_time,
          wallet,
          betting_blocked: incoming.betting_blocked ?? previous.betting_blocked,
        },
        highestRoundNumber,
        roundChanged: false,
      };
    }
  }

  if (
    incomingRoundNum !== null &&
    (highestRoundNumber === null || incomingRoundNum > highestRoundNumber)
  ) {
    highestRoundNumber = incomingRoundNum;
  }

  const previousRound = previous?.round ?? null;
  if (!previousRound || !incomingRound || previousRound.id !== incomingRound.id) {
    return {
      snapshot: {
        ...incoming,
        wallet,
      },
      highestRoundNumber,
      roundChanged: Boolean(previousRound && incomingRound?.id !== previousRound.id),
    };
  }

  // Same round: merge my_bets, bettors, and enforce strict phase monotonicity.
  const incomingBetIds = new Set(incoming.my_bets.map((bet) => bet.id));
  const missingBets = (previous?.my_bets ?? []).filter(
    (bet) => bet.round_id === incomingRound.id && !incomingBetIds.has(bet.id),
  );
  const mergedMyBets = missingBets.length
    ? [...incoming.my_bets, ...missingBets]
    : incoming.my_bets;

  const mergedBettors = mergeRoundBettors(
    previousRound.bettors ?? [],
    incomingRound.bettors ?? [],
  );

  const prevRank = getPhaseRank(previousRound.status, previousRound.phase_seq);
  const nextRank = getPhaseRank(incomingRound.status, incomingRound.phase_seq);
  const dailyRoundNumber =
    incomingRound.daily_round_number ?? previousRound.daily_round_number;

  let mergedRound: SnapshotRound;
  if (nextRank < prevRank) {
    // Incoming poll/snapshot is behind our already-observed phase for this round.
    mergedRound = {
      ...incomingRound,
      daily_round_number: dailyRoundNumber,
      status: previousRound.status,
      phase_seq: previousRound.phase_seq ?? prevRank,
      locked_at: previousRound.locked_at ?? incomingRound.locked_at,
      lock_ends_at: previousRound.lock_ends_at ?? incomingRound.lock_ends_at,
      drawing_started_at:
        previousRound.drawing_started_at ?? incomingRound.drawing_started_at,
      result_reveal_at:
        previousRound.result_reveal_at ?? incomingRound.result_reveal_at,
      result_ends_at:
        previousRound.result_ends_at ?? incomingRound.result_ends_at,
      winning_option_index:
        previousRound.winning_option_index ?? incomingRound.winning_option_index,
      special: previousRound.special ?? incomingRound.special,
      winning_slot_index:
        previousRound.winning_slot_index ?? incomingRound.winning_slot_index,
      result: previousRound.result ?? incomingRound.result,
      bettors: mergedBettors,
    };
  } else {
    mergedRound = {
      ...incomingRound,
      daily_round_number: dailyRoundNumber,
      phase_seq: Math.max(prevRank, nextRank),
      locked_at: incomingRound.locked_at ?? previousRound.locked_at,
      lock_ends_at: incomingRound.lock_ends_at ?? previousRound.lock_ends_at,
      drawing_started_at:
        incomingRound.drawing_started_at ?? previousRound.drawing_started_at,
      result_reveal_at:
        incomingRound.result_reveal_at ?? previousRound.result_reveal_at,
      result_ends_at:
        incomingRound.result_ends_at ?? previousRound.result_ends_at,
      winning_option_index:
        incomingRound.winning_option_index ?? previousRound.winning_option_index,
      special: incomingRound.special ?? previousRound.special,
      winning_slot_index:
        incomingRound.winning_slot_index ?? previousRound.winning_slot_index,
      result: incomingRound.result ?? previousRound.result,
      bettors: mergedBettors,
    };
  }

  return {
    snapshot: {
      ...incoming,
      wallet,
      my_bets: mergedMyBets,
      round: mergedRound,
    },
    highestRoundNumber,
    roundChanged: false,
  };
}

export function isStaleRoundEvent(params: {
  current: GreedySnapshot | null;
  eventRoundId: string;
  eventRoundNumber?: string | null;
  targetStatus: RoundStatus;
  eventPhaseSeq?: number | null;
  highestRoundNumber: bigint | null;
  closedRoundIds?: ReadonlySet<string>;
}): boolean {
  const {
    current,
    eventRoundId,
    eventRoundNumber,
    targetStatus,
    eventPhaseSeq,
    highestRoundNumber,
    closedRoundIds,
  } = params;

  if (closedRoundIds?.has(eventRoundId)) return true;

  const eventNum = parseBigIntOrNull(eventRoundNumber);
  if (
    highestRoundNumber !== null &&
    eventNum !== null &&
    eventNum < highestRoundNumber
  ) {
    return true;
  }

  const currentRound = current?.round;
  if (!currentRound) return false;

  if (currentRound.id !== eventRoundId) {
    const currentNum = parseBigIntOrNull(currentRound.round_number);
    if (currentNum !== null && eventNum !== null && eventNum < currentNum) {
      return true;
    }
    return false;
  }

  const currentRank = getPhaseRank(currentRound.status, currentRound.phase_seq);
  const targetRank = getPhaseRank(targetStatus, eventPhaseSeq);
  return targetRank < currentRank;
}

export function applyRoundLockedEvent(
  current: GreedySnapshot,
  payload: RoundLockedEvent,
): GreedySnapshot {
  if (!current.round || current.round.id !== payload.round_id) return current;
  const currentRank = getPhaseRank(current.round.status, current.round.phase_seq);
  const targetRank = getPhaseRank("betting_locked", payload.phase_seq);
  if (targetRank < currentRank) return current;

  const lockedAtMs = new Date(payload.locked_at).getTime();
  const computedLockEndsAt =
    payload.lock_ends_at ??
    (Number.isFinite(lockedAtMs)
      ? new Date(lockedAtMs + current.round.lock_duration_ms).toISOString()
      : current.round.lock_ends_at ?? null);

  return {
    ...current,
    round: {
      ...current.round,
      status: currentRank > targetRank ? current.round.status : "betting_locked",
      phase_seq: Math.max(currentRank, targetRank),
      locked_at: payload.locked_at ?? current.round.locked_at ?? null,
      lock_ends_at: computedLockEndsAt,
    },
  };
}

export function applyRoundDrawingEvent(
  current: GreedySnapshot,
  payload: RoundDrawingEvent,
): GreedySnapshot {
  if (!current.round || current.round.id !== payload.round_id) return current;
  const currentRank = getPhaseRank(current.round.status, current.round.phase_seq);
  const targetRank = getPhaseRank("drawing", payload.phase_seq);
  if (targetRank < currentRank) return current;

  return {
    ...current,
    round: {
      ...current.round,
      status: currentRank > targetRank ? current.round.status : "drawing",
      phase_seq: Math.max(currentRank, targetRank),
      drawing_started_at:
        payload.drawing_started_at ?? current.round.drawing_started_at,
      result_reveal_at:
        payload.result_reveal_at ?? current.round.result_reveal_at,
      winning_option_index:
        typeof payload.winning_option_index === "number"
          ? payload.winning_option_index
          : current.round.winning_option_index,
      winning_slot_index:
        typeof payload.winning_slot_index === "number"
          ? payload.winning_slot_index
          : current.round.winning_slot_index,
      special: payload.special ?? current.round.special ?? null,
    },
  };
}

export function applyRoundResultEvent(
  current: GreedySnapshot,
  payload: RoundResultEvent,
): GreedySnapshot | null {
  if (!current.round || current.round.id !== payload.round_id) return null;
  const currentRank = getPhaseRank(current.round.status, current.round.phase_seq);
  const targetRank = getPhaseRank("result_revealed", payload.phase_seq);
  if (targetRank < currentRank && current.round.result) return current;

  // A special result names the corner label, not one of the round's options.
  const special = payload.special ?? null;
  const winningOption = special
    ? payload.winning_option
    : current.round.options.find(
        (option) => option.id === payload.winning_option.id,
      );
  if (!winningOption) return null;

  const winningOptionIndex =
    typeof payload.winning_option_index === "number"
      ? payload.winning_option_index
      : (current.round.winning_option_index ?? undefined);

  const revealedAtMs = new Date(payload.revealed_at).getTime();
  const computedResultEndsAt =
    payload.result_ends_at ??
    (Number.isFinite(revealedAtMs)
      ? new Date(revealedAtMs + current.round.result_duration_ms).toISOString()
      : current.round.result_ends_at ?? null);

  return {
    ...current,
    round: {
      ...current.round,
      status: currentRank > targetRank ? current.round.status : "result_revealed",
      phase_seq: Math.max(currentRank, targetRank),
      result_ends_at: computedResultEndsAt,
      winning_option_index:
        typeof winningOptionIndex === "number"
          ? winningOptionIndex
          : current.round.winning_option_index,
      winning_slot_index:
        typeof payload.winning_slot_index === "number"
          ? payload.winning_slot_index
          : current.round.winning_slot_index,
      special: special ?? current.round.special ?? null,
      result: {
        round_id: payload.round_id,
        winning_option: { ...winningOption, ...payload.winning_option } as PublicOption,
        winning_slot_index: payload.winning_slot_index,
        winning_option_index: winningOptionIndex ?? undefined,
        special,
        revealed_at: payload.revealed_at,
        top_winners: payload.top_winners ?? [],
      },
    },
  };
}

export function resolveRoundLockEndsAt(round: SnapshotRound | null | undefined): string | null {
  if (!round) return null;
  if (round.lock_ends_at) return round.lock_ends_at;
  const anchorIso = round.locked_at ?? round.betting_ends_at;
  if (!anchorIso) return null;
  const anchorMs = new Date(anchorIso).getTime();
  if (!Number.isFinite(anchorMs)) return null;
  return new Date(anchorMs + Math.max(0, round.lock_duration_ms || 0)).toISOString();
}

/**
 * Derives the authoritative display/interaction phase from server status +
 * server `betting_ends_at`. Once the server deadline passes, betting is locked
 * immediately without waiting for a delayed poll/socket frame.
 */
export function deriveEffectiveRoundStatus(
  round: SnapshotRound | null | undefined,
  serverNowMs: number,
): RoundStatus | null {
  if (!round) return null;
  if (round.status === "betting_open" && round.betting_ends_at) {
    const endsAtMs = new Date(round.betting_ends_at).getTime();
    if (Number.isFinite(endsAtMs) && serverNowMs >= endsAtMs) {
      return "betting_locked";
    }
  }
  return round.status;
}

function ceilSeconds(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

export function getCenterStageDisplay(params: {
  round: SnapshotRound | null;
  effectivePhase: RoundStatus | null;
  bettingRemainingMs: number;
  lockRemainingMs: number;
  drawingRemainingMs: number;
}): {
  label: string;
  value: string;
  isBetting: boolean;
  isDrawing: boolean;
} {
  const {
    round,
    effectivePhase,
    bettingRemainingMs,
    lockRemainingMs,
    drawingRemainingMs,
  } = params;

  if (!round || !effectivePhase) {
    return {
      label: "Next round",
      value: "…",
      isBetting: false,
      isDrawing: false,
    };
  }

  const isPublicResult =
    Boolean(round.result) ||
    effectivePhase === "result_revealed" ||
    effectivePhase === "settling" ||
    effectivePhase === "settled" ||
    effectivePhase === "closed";

  if (effectivePhase === "cancelled") {
    return {
      label: "Round cancelled",
      value: "↻",
      isBetting: false,
      isDrawing: false,
    };
  }

  if (isPublicResult) {
    return {
      label: round.result?.special ? `${round.result.special.label} round!` : "Winner",
      value: "✓",
      isBetting: false,
      isDrawing: false,
    };
  }

  if (effectivePhase === "drawing") {
    const secs = ceilSeconds(drawingRemainingMs);
    return {
      label: "The result is coming",
      value: secs > 0 ? String(secs) : "…",
      isBetting: false,
      isDrawing: true,
    };
  }

  if (effectivePhase === "betting_locked" || effectivePhase === "result_ready") {
    const secs = ceilSeconds(lockRemainingMs);
    return {
      label: "Bets locked",
      value: secs > 0 ? `${secs}s` : "🔒",
      isBetting: false,
      isDrawing: false,
    };
  }

  if (effectivePhase === "betting_open" && bettingRemainingMs > 0) {
    return {
      label: "Select time",
      value: `${Math.max(1, ceilSeconds(bettingRemainingMs))}s`,
      isBetting: true,
      isDrawing: false,
    };
  }

  return {
    label: "Bets locked",
    value: lockRemainingMs > 0 ? `${ceilSeconds(lockRemainingMs)}s` : "🔒",
    isBetting: false,
    isDrawing: false,
  };
}

export type BottomPanelCopy = {
  badge: string;
  cta: string;
  variant: "open" | "pending" | "closed" | "locked";
};

export function getBottomPanelCopy(params: {
  effectivePhase: RoundStatus | null;
  isPlacingBet: boolean;
  walletLockReason: string | null;
  operatorHeld: boolean;
}): BottomPanelCopy {
  const { effectivePhase, isPlacingBet, walletLockReason, operatorHeld } = params;

  if (walletLockReason) {
    return {
      badge: "Betting disabled",
      cta: "Wallet locked in host app",
      variant: "locked",
    };
  }

  if (operatorHeld) {
    return {
      badge: "Table paused",
      cta: "Betting paused — round finishing",
      variant: "closed",
    };
  }

  if (effectivePhase === "betting_open") {
    if (isPlacingBet) {
      return {
        badge: "Confirming",
        cta: "Placing bet…",
        variant: "pending",
      };
    }
    return {
      badge: "Quick selection",
      cta: "Choose a coin and bet here ›",
      variant: "open",
    };
  }

  if (effectivePhase === "betting_locked" || effectivePhase === "result_ready") {
    return {
      badge: "Betting closed",
      cta: "Bets locked — result is coming",
      variant: "closed",
    };
  }

  if (effectivePhase === "drawing") {
    return {
      badge: "Drawing",
      cta: "The result is coming",
      variant: "closed",
    };
  }

  if (effectivePhase === "cancelled") {
    return {
      badge: "Round cancelled",
      cta: "Round cancelled — refunding bets",
      variant: "closed",
    };
  }

  return {
    badge: "Round complete",
    cta: "Round finished — next round starting",
    variant: "closed",
  };
}

export function formatGreedyHeaderRoundLabel(
  dailyRoundNumber: number | null | undefined,
): string {
  if (
    typeof dailyRoundNumber === "number" &&
    Number.isInteger(dailyRoundNumber) &&
    dailyRoundNumber > 0
  ) {
    return `Today's Round #${dailyRoundNumber}`;
  }
  return "Today's Round";
}

export const FRIENDLY_WALLET_LOCKED_MESSAGE =
  "Your wallet is locked in the host app, so bets cannot be placed right now. Please unlock your wallet in the app or contact support.";

export function classifyPlayerBetError(error: unknown): {
  message: string;
  isWalletLocked: boolean;
  persistent: boolean;
} {
  const rawMessage =
    error instanceof Error ? error.message.trim() : "Bet could not be placed. Please try again.";
  const code = error instanceof ApiError ? error.code : undefined;
  const status = error instanceof ApiError ? error.status : undefined;

  if (
    code === "HOST_WALLET_LOCKED" ||
    code === "APP_DISABLED" ||
    status === 423 ||
    /\b(diamonds are locked|wallet is (temporarily )?locked|wallet.*frozen|betting is disabled for this account)\b/i.test(
      rawMessage,
    )
  ) {
    const cleanReason =
      code === "APP_DISABLED"
        ? "Betting is currently disabled for your account. Please contact support."
        : FRIENDLY_WALLET_LOCKED_MESSAGE;
    return {
      message: cleanReason,
      isWalletLocked: true,
      persistent: true,
    };
  }

  if (
    code === "INSUFFICIENT_BALANCE" ||
    /\b(insufficient wallet balance|not enough coins)\b/i.test(rawMessage)
  ) {
    return {
      message: "Not enough coins in your wallet for this bet.",
      isWalletLocked: false,
      persistent: false,
    };
  }

  if (
    code === "HOST_WALLET_TIMEOUT" ||
    status === 504 ||
    /\bdid not respond to bet debit\b/i.test(rawMessage)
  ) {
    return {
      message: "Your wallet did not answer in time, so this bet was not placed. If any coins were taken they are returned automatically.",
      isWalletLocked: false,
      persistent: true,
    };
  }

  if (
    code === "HOST_WALLET_ERROR" ||
    /^Host wallet rejected bet debit:/i.test(rawMessage) ||
    /^Host wallet /i.test(rawMessage)
  ) {
    return {
      message: "Your wallet declined this bet. No coins were deducted.",
      isWalletLocked: false,
      persistent: true,
    };
  }

  return {
    message: rawMessage || "Bet could not be placed. Please try again.",
    isWalletLocked: false,
    persistent: false,
  };
}
