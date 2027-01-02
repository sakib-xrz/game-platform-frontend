"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { teenPattiApi, ApiError } from "@/lib/api";
import { openTable, resultDisplayMs, snapshotOffset } from "@/lib/round-transition";
import { useRoundOpeningRecovery } from "./use-round-opening-recovery";
import { unpackPublicBets } from "@/lib/bet-packet";
import { betConfirmation } from "@/lib/bet-confirmation";
import { createBetRequestId } from "@/lib/request-id";
import { getGameSocket, watchServerRestart } from "@/lib/socket";
import { applyTableBatch, mergeRoundPublicState } from "@/lib/teen-patti-public-state";
import { showToast, type ToastKind } from "@/lib/toast";
import type {
  BetAcceptedEvent,
  DealtHand,
  PlayerBet,
  PublicBetAggregate,
  PublicBetPlacedEvent,
  PublicDeck,
  RoundDrawingEvent,
  RoundLockedEvent,
  RoundOpenedEvent,
  RoundResultEvent,
  TeenPattiSnapshot,
  WalletBalanceEvent,
} from "@/types/teen-patti";

export type GameNotice = {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
} | null;

type PendingBet = ReturnType<typeof betConfirmation>;

function isUncertainBetError(error: unknown): error is ApiError {
  return error instanceof ApiError
    && (
      error.status === 0
      || error.status === 408
      || (error.status === 409 && error.message.toLowerCase().includes("already being processed"))
    );
}

function parseCoinAmount(value: string): bigint | null {
  try {
    const parsed = BigInt(value);
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

function eventAlreadySeen(eventId: unknown, seen: Set<string>): boolean {
  if (typeof eventId !== "string" || !eventId) return false;
  if (seen.has(eventId)) return true;
  seen.add(eventId);
  if (seen.size > 300) {
    const first = seen.values().next().value as string | undefined;
    if (first) seen.delete(first);
  }
  return false;
}

function mergeResultIntoSnapshot(
  current: TeenPattiSnapshot | null,
  payload: RoundResultEvent,
): TeenPattiSnapshot | null {
  if (!current?.round || current.round.id !== payload.round_id) return current;
  if (current.round.result) return current;
  const hands = (payload.hands ?? []) as DealtHand[];
  const winningDeck = current.round.options.find(
    (deck) => deck.id === payload.winning_option.id,
  );
  if (!winningDeck) return current;
  return {
    ...current,
    round: {
      ...current.round,
      status: "result_revealed",
      result: {
        round_id: payload.round_id,
        revealed_at: payload.revealed_at,
        winning_option: { ...winningDeck, ...payload.winning_option },
        hands,
        top_winners: payload.top_winners,
      },
    },
  };
}

export function useTeenPattiGame() {
  const [snapshot, setSnapshot] = useState<TeenPattiSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingOptionIds, setPendingOptionIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pendingOptionAmounts, setPendingOptionAmounts] = useState<ReadonlyMap<string, bigint>>(
    () => new Map(),
  );
  const [pendingBetTotal, setPendingBetTotal] = useState(0n);
  const [connected, setConnected] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  const mountedRef = useRef(false);
  const snapshotRef = useRef<TeenPattiSnapshot | null>(null);
  const revealedRoundIdRef = useRef<string | null>(null);
  const recoveryInFlightRef = useRef<Promise<void> | null>(null);
  const recoveryQueuedReasonRef = useRef<string | null>(null);
  const pendingBetAmountsRef = useRef(new Map<string, PendingBet>());
  const seenEventIdsRef = useRef(new Set<string>());
  const resultCloseTimerRef = useRef<number | null>(null);
  const openSequence = useRef(0);
  const highestRound = useRef(0n);
  const serverOffsetRef = useRef(0);
  const earlyPublicBetsRef = useRef<PublicBetPlacedEvent[]>([]);
  const applyPublicBetRef = useRef<((events: PublicBetPlacedEvent[]) => void) | null>(null);

  const updateSnapshot = useCallback((
    updater: (current: TeenPattiSnapshot | null) => TeenPattiSnapshot | null,
  ) => {
    const current = snapshotRef.current;
    const updated = updater(current);
    if (updated === current) return updated;
    snapshotRef.current = updated;
    setSnapshot(updated);
    return updated;
  }, []);

  const syncPendingBets = useCallback(() => {
    const optionIds = new Set<string>();
    const optionAmounts = new Map<string, bigint>();
    for (const pendingBet of pendingBetAmountsRef.current.values()) {
      optionIds.add(pendingBet.optionId);
      optionAmounts.set(
        pendingBet.optionId,
        (optionAmounts.get(pendingBet.optionId) ?? 0n) + pendingBet.amount,
      );
    }
    setPendingOptionIds(optionIds);
    setPendingOptionAmounts(optionAmounts);
    setPendingBetTotal(
      Array.from(pendingBetAmountsRef.current.values())
        .reduce((total, pendingBet) => total + pendingBet.amount, 0n),
    );
  }, []);

  const pushNotice = useCallback((kind: ToastKind, message: string) => {
    showToast(kind, message);
  }, []);

  const openResultModal = useCallback((roundId: string, duration: number, age: number, watched: boolean) => {
    if (revealedRoundIdRef.current === roundId) return;
    revealedRoundIdRef.current = roundId;
    const displayMs = resultDisplayMs(duration, age, watched);
    if (!displayMs) return;
    if (resultCloseTimerRef.current !== null) window.clearTimeout(resultCloseTimerRef.current);
    setResultModalOpen(true);
    resultCloseTimerRef.current = window.setTimeout(() => setResultModalOpen(false), displayMs);
  }, []);

  const replayEarlyPublicBets = useCallback((roundId: string | null) => {
    const buffered = earlyPublicBetsRef.current;
    if (!buffered.length) return;
    earlyPublicBetsRef.current = [];
    const apply = applyPublicBetRef.current;
    if (!roundId || !apply) return;
    apply(buffered
      .filter((event) => event.round_id === roundId)
      .sort((left, right) => left.round_bet_count - right.round_bet_count));
  }, []);

  const recover = useCallback((reason: string = "manual"): Promise<void> => {
    if (recoveryInFlightRef.current) {
      if (!recoveryQueuedReasonRef.current || reason === "manual") {
        recoveryQueuedReasonRef.current = reason;
      }
      return recoveryInFlightRef.current;
    }

    const runRecovery = async () => {
      let activeReason: string | null = reason;
      if (snapshotRef.current) setRefreshing(true);

      while (activeReason && mountedRef.current) {
        recoveryQueuedReasonRef.current = null;

        try {
          const sequence = openSequence.current;
          const requestedAt = Date.now();
          const next = await teenPattiApi.getSnapshot();
          if (sequence !== openSequence.current ||
              (next.round && BigInt(next.round.round_number) < highestRound.current)) {
            activeReason = recoveryQueuedReasonRef.current;
            continue;
          }
          const finishedAt = Date.now();
          if (!mountedRef.current) return;
          if (
            next.round
            && (
              !Number.isSafeInteger(next.round.round_bet_count)
              || next.round.round_bet_count < 0
            )
          ) {
            throw new Error("Teen Patti snapshot has an invalid bet watermark");
          }

          // The API stamps server_time after assembling the snapshot, so the
          // receive time (not the HTTP midpoint) is the matching clock edge.
          const offset = snapshotOffset(
            next.server_time, finishedAt, snapshotRef.current ? serverOffsetRef.current : null, finishedAt - requestedAt,
          );
          serverOffsetRef.current = offset;
          setServerOffsetMs(offset);

          if (next.round) highestRound.current = BigInt(next.round.round_number);
          const previousSnapshot = snapshotRef.current;
          const previousRoundId = previousSnapshot?.round?.id ?? null;
          const nextRoundId = next.round?.id ?? null;

          const nextPlayer = next.player ?? {
            user_id: next.wallet.user_id,
            display_name: null,
            avatar_url: null,
          };
          let reconciled: TeenPattiSnapshot = { ...next, player: nextPlayer };
          if (
            previousSnapshot?.wallet.id === next.wallet.id
            && previousSnapshot.wallet.version > next.wallet.version
          ) {
            reconciled = { ...reconciled, wallet: previousSnapshot.wallet };
          }
          if (
            previousSnapshot?.player?.user_id === nextPlayer.user_id
            && (previousSnapshot.player.display_name || previousSnapshot.player.avatar_url)
          ) {
            reconciled = {
              ...reconciled,
              player: {
                ...nextPlayer,
                display_name: nextPlayer.display_name ?? previousSnapshot.player.display_name,
                avatar_url: nextPlayer.avatar_url ?? previousSnapshot.player.avatar_url,
              },
            };
          }
          if (previousRoundId && previousRoundId === nextRoundId) {
            const nextBetIds = new Set(next.my_bets.map((bet) => bet.id));
            const missingBets = previousSnapshot?.my_bets.filter(
              (bet) => bet.round_id === nextRoundId && !nextBetIds.has(bet.id),
            ) ?? [];
            if (missingBets.length) {
              reconciled = {
                ...reconciled,
                my_bets: [...next.my_bets, ...missingBets],
              };
            }
            if (reconciled.round) {
              const previousRound = previousSnapshot?.round;
              reconciled = {
                ...reconciled,
                round: {
                  ...reconciled.round,
                  ...(previousSnapshot?.round?.result && !reconciled.round.result
                    ? {
                        status: previousSnapshot.round.status,
                        result: previousSnapshot.round.result,
                      }
                    : {}),
                  ...(previousRound
                    ? mergeRoundPublicState(previousRound, reconciled.round)
                    : {}),
                },
              };
            }
          }

          snapshotRef.current = reconciled;
          setSnapshot(reconciled);
          replayEarlyPublicBets(reconciled.round?.id ?? null);
          setFatalError(null);

          const recoveredRequestIds = new Set(
            next.my_bets.map((bet) => bet.client_request_id),
          );
          const roundChanged = Boolean(previousRoundId && nextRoundId !== previousRoundId);
          let pendingChanged = false;
          for (const [requestId, pendingBet] of pendingBetAmountsRef.current) {
            if (
              recoveredRequestIds.has(requestId)
              || (roundChanged && pendingBet.roundId !== nextRoundId)
            ) {
              pendingBetAmountsRef.current.delete(requestId);
              pendingChanged = true;
            }
          }
          if (pendingChanged) {
            syncPendingBets();
          }

          if (roundChanged) {
            setResultModalOpen(false);
            if (resultCloseTimerRef.current !== null) {
              window.clearTimeout(resultCloseTimerRef.current);
              resultCloseTimerRef.current = null;
            }
          }

          if (reconciled.round?.result && reconciled.round.id !== revealedRoundIdRef.current) {
            const revealAt = reconciled.round.result.revealed_at
              ? new Date(reconciled.round.result.revealed_at).getTime()
              : 0;
            const ageMs = revealAt ? Date.now() + offset - revealAt : 0;
            openResultModal(reconciled.round.id, reconciled.round.result_duration_ms, ageMs,
              previousRoundId === reconciled.round.id);
          }
        } catch (error) {
          if (!mountedRef.current) return;
          const message = error instanceof Error ? error.message : "Unable to load the game";
          if (!snapshotRef.current) setFatalError(message);
          if (activeReason === "manual") pushNotice("error", message);
        }

        activeReason = recoveryQueuedReasonRef.current;
      }
    };

    const recoveryTask = runRecovery().finally(() => {
      if (recoveryInFlightRef.current === recoveryTask) {
        recoveryInFlightRef.current = null;
      }
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    });
    recoveryInFlightRef.current = recoveryTask;
    return recoveryTask;
  }, [openResultModal, pushNotice, replayEarlyPublicBets, syncPendingBets]);

  useRoundOpeningRecovery(snapshot, serverOffsetMs, recover);

  const placeBet = useCallback(async (
    option: PublicDeck,
    amount: string,
    onSubmitted?: () => void,
  ) => {
    const current = snapshotRef.current;
    const round = current?.round;
    if (!current || !round) {
      pushNotice("error", "No active round is available.");
      return false;
    }
    if (current.game.status !== "active") {
      pushNotice("info", "Teen Patti is not accepting bets right now.");
      void recover("game-unavailable");
      return false;
    }
    if (round.status !== "betting_open") {
      pushNotice("info", "Betting is closed for this round.");
      void recover("bet-closed");
      return false;
    }
    if (
      !round.betting_ends_at
      || Date.now() + serverOffsetMs >= new Date(round.betting_ends_at).getTime()
    ) {
      pushNotice("info", "Betting has closed for this round.");
      void recover("bet-deadline");
      return false;
    }

    const betAmount = parseCoinAmount(amount);
    if (betAmount === null || betAmount === 0n) {
      pushNotice("error", "This chip value is not valid.");
      return false;
    }
    const currentOption = round.options.find(
      (candidate) => candidate.id === option.id && candidate.is_enabled !== false,
    );
    if (!currentOption) {
      pushNotice("error", "This hand is not available for the current round.");
      void recover("option-unavailable");
      return false;
    }
    const isEnabledChip = round.chip_values.some(
      (chip) => chip.is_enabled !== false && parseCoinAmount(chip.amount) === betAmount,
    );
    if (!isEnabledChip) {
      pushNotice("error", "Choose one of the enabled chip values.");
      void recover("chip-unavailable");
      return false;
    }

    const roundExposure = current.my_bets.reduce(
      (total, bet) => bet.round_id === round.id ? total + BigInt(bet.amount) : total,
      0n,
    );
    const pendingExposure = Array.from(pendingBetAmountsRef.current.values())
      .reduce((total, pendingBet) => total + pendingBet.amount, 0n);
    if (betAmount < BigInt(round.min_bet) || betAmount > BigInt(round.max_single_bet)) {
      pushNotice(
        "error",
        `Choose a chip between ${formatCoinAmount(round.min_bet)} and ${formatCoinAmount(round.max_single_bet)}.`,
      );
      return false;
    }
    if (roundExposure + pendingExposure + betAmount > BigInt(round.max_round_bet)) {
      const remaining = BigInt(round.max_round_bet) - roundExposure - pendingExposure;
      pushNotice("error", `Round limit reached. You can add ${formatCoinAmount(remaining.toString())}.`);
      return false;
    }
    if (BigInt(current.wallet.balance) - pendingExposure < betAmount) {
      pushNotice("error", "Not enough coins for this chip.");
      return false;
    }

    const clientRequestId = createBetRequestId();
    const pending = betConfirmation(clientRequestId, round.id, currentOption.id, betAmount);
    pendingBetAmountsRef.current.set(clientRequestId, pending);
    syncPendingBets();
    onSubmitted?.();
    let keepPendingUntilRoundChanges = false;
    try {
      const betPayload = {
        round_id: round.id,
        option_id: currentOption.id,
        amount: betAmount.toString(),
        client_request_id: clientRequestId,
      };
      let response;
      try {
        response = await pending.waitFor(teenPattiApi.placeBet(betPayload));
      } catch (firstError) {
        if (!isUncertainBetError(firstError)) throw firstError;

        // The server may have committed even when the response was lost.
        // Replay the exact same idempotency key so confirmation can never
        // create a second wager.
        pushNotice("info", "Connection interrupted. Confirming your bet…");
        response = await pending.waitFor(teenPattiApi.placeBet(betPayload));
      }

      updateSnapshot((existing) => {
        if (!existing) return existing;
        const wallet = response.wallet_version >= existing.wallet.version
          ? {
              ...existing.wallet,
              balance: response.wallet_balance,
              version: response.wallet_version,
            }
          : existing.wallet;
        if (existing.round?.id !== response.round_id) {
          return { ...existing, wallet };
        }
        if (existing.my_bets.some((bet) => bet.id === response.bet_id)) {
          return {
            ...existing,
            wallet,
          };
        }
        const optimisticBet: PlayerBet = {
          id: response.bet_id,
          round_id: response.round_id,
          client_request_id: response.client_request_id,
          amount: response.amount,
          accepted_at: response.accepted_at,
          option: currentOption,
          settlement: null,
        };
        return {
          ...existing,
          wallet,
          my_bets: [...existing.my_bets, optimisticBet],
        };
      });

      pushNotice("success", `${formatCoinAmount(response.amount)} on ${currentOption.name}`);
      return true;
    } catch (error) {
      if (isUncertainBetError(error)) {
        keepPendingUntilRoundChanges = true;
        pushNotice("info", "Still confirming this bet. Its amount remains reserved for your safety.");
        await recover("bet-uncertain");
      } else {
        const message = error instanceof Error ? error.message : "Bet could not be placed";
        pushNotice("error", message);
        if (
          error instanceof ApiError
          && (error.status === 400 || error.status === 409 || error.status === 503)
        ) {
          void recover("bet-rejected");
        }
      }
      return false;
    } finally {
      const pendingBet = pendingBetAmountsRef.current.get(clientRequestId);
      if (!keepPendingUntilRoundChanges && pendingBet?.requestId === clientRequestId) {
        pendingBetAmountsRef.current.delete(clientRequestId);
      }
      if (mountedRef.current) {
        syncPendingBets();
      }
    }
  }, [pushNotice, recover, serverOffsetMs, syncPendingBets, updateSnapshot]);

  useEffect(() => {
    mountedRef.current = true;
    let socket: Socket | null = null;
    let stopWatchingRestart: (() => void) | undefined;

    const handleDurableEvent = (payload: { event_id?: string }, action: () => void) => {
      if (eventAlreadySeen(payload?.event_id, seenEventIdsRef.current)) return;
      action();
    };

    const onConnected = () => {
      setConnected(true);
      // Betting deadlines come from PostgreSQL. Keep the last snapshot-derived
      // DB clock offset instead of replacing it with the app-server handshake
      // clock; the connect handler immediately queues an authoritative refresh.
    };

    const onDisconnect = () => setConnected(false);

    const patchRound = (
      roundId: string,
      patch: Partial<NonNullable<TeenPattiSnapshot["round"]>>,
    ) => {
      updateSnapshot((current) => {
        if (!current?.round || current.round.id !== roundId) return current;
        return { ...current, round: { ...current.round, ...patch } };
      });
    };

    const onRoundRefresh = (payload: { event_id?: string }) => {
      handleDurableEvent(payload, () => void recover("socket-round"));
    };

    const onRoundOpened = (payload: RoundOpenedEvent) => {
      handleDurableEvent(payload, () => {
        if (!/^\d+$/.test(payload.round_number) || BigInt(payload.round_number) <= highestRound.current) return;
        const current = snapshotRef.current;
        if (current) {
          const next = openTable(current, payload, Date.now() + serverOffsetRef.current);
          setResultModalOpen(false);
          if (resultCloseTimerRef.current !== null) window.clearTimeout(resultCloseTimerRef.current);
          if (next) {
            openSequence.current++;
            highestRound.current = BigInt(payload.round_number);
            snapshotRef.current = next;
            setSnapshot(next);
            pendingBetAmountsRef.current.clear();
            syncPendingBets();
            replayEarlyPublicBets(payload.round_id);
          }
        }
        void recover("socket-opened");
      });
    };

    const onRoundLocked = (payload: RoundLockedEvent) => {
      handleDurableEvent(payload, () => {
        patchRound(payload.round_id, { status: "betting_locked" });
        void recover("socket-round");
      });
    };

    const onRoundDrawing = (payload: RoundDrawingEvent) => {
      handleDurableEvent(payload, () => {
        patchRound(payload.round_id, {
          status: "drawing",
          drawing_started_at: payload.drawing_started_at ?? snapshotRef.current?.round?.drawing_started_at,
          result_reveal_at: payload.result_reveal_at ?? snapshotRef.current?.round?.result_reveal_at,
        });
        void recover("socket-round");
      });
    };

    const onPlatformGameRefresh = (payload: { event_id?: string; game_code?: string }) => {
      if (payload.game_code !== "TEEN_PATTI") return;
      onRoundRefresh(payload);
    };

    const onRoundResult = (payload: RoundResultEvent) => {
      handleDurableEvent(payload, () => {
        const currentRound = snapshotRef.current?.round;
        if (currentRound?.id !== payload.round_id) {
          // Durable result delivery can arrive after its round has left the
          // screen. Refresh state, but never arm a modal for that old round.
          void recover("socket-result-round-mismatch");
          return;
        }
        const existingResult = currentRound.result;
        const winningOptionExists = currentRound.options.some(
          (option) => option.id === payload.winning_option.id,
        );
        const revealedAt = new Date(payload.revealed_at).getTime();
        if (
          !winningOptionExists
          || !Number.isFinite(revealedAt)
          || (existingResult
            && (
              existingResult.round_id !== payload.round_id
              || existingResult.winning_option.id !== payload.winning_option.id
              || existingResult.revealed_at !== payload.revealed_at
            ))
        ) {
          void recover("socket-result-invalid");
          return;
        }
        const resultAgeMs = Math.max(
          0,
          Date.now() + serverOffsetRef.current - revealedAt,
        );
        updateSnapshot((current) => mergeResultIntoSnapshot(current, payload) ?? current);
        openResultModal(payload.round_id, currentRound.result_duration_ms, resultAgeMs, true);
        void recover("socket-result");
      });
    };

    const onBetAccepted = (payload: BetAcceptedEvent) => {
      handleDurableEvent(payload, () => {
        updateSnapshot((current) => {
          if (!current) return current;
          const wallet = payload.wallet_version >= current.wallet.version
            ? {
                ...current.wallet,
                balance: payload.wallet_balance,
                version: payload.wallet_version,
              }
            : current.wallet;
          if (
            current.round?.id !== payload.round_id
            || current.my_bets.some((bet) => bet.id === payload.bet_id)
          ) {
            return { ...current, wallet };
          }
          const option = current.round.options.find((item) => item.id === payload.option_id);
          if (!option) {
            return { ...current, wallet };
          }
          const optimisticBet: PlayerBet = {
            id: payload.bet_id,
            round_id: payload.round_id,
            client_request_id: payload.client_request_id,
            amount: payload.amount,
            accepted_at: payload.accepted_at,
            option,
            settlement: null,
          };
          return {
            ...current,
            wallet,
            my_bets: [...current.my_bets, optimisticBet],
          };
        });
        const pendingBet = pendingBetAmountsRef.current.get(payload.client_request_id);
        if (pendingBet?.confirm(payload)) {
          pendingBetAmountsRef.current.delete(payload.client_request_id);
          syncPendingBets();
        }
      });
    };

    const applyPublicBets = (events: PublicBetPlacedEvent[]) => {
      const current = snapshotRef.current;
      const round = current?.round;
      // A bot burst may arrive before the opening snapshot. Replay the
      // matching buffer as a single packet, without deduplicating it twice.
      const matching: PublicBetPlacedEvent[] = [];
      for (const event of events) {
        if (round && event.round_id === round.id) matching.push(event);
        else if (earlyPublicBetsRef.current.length < 500) earlyPublicBetsRef.current.push(event);
      }
      if (matching.length !== events.length) {
        void recover(round ? "socket-public-bet-round-mismatch" : "socket-public-bet-missing-round");
      }
      if (!matching.length) return;
      updateSnapshot((snapshot) => applyTableBatch(snapshot, matching, recover));
    };
    applyPublicBetRef.current = applyPublicBets;

    const onPublicBetBatch = (packet: unknown) => {
      const events = unpackPublicBets<PublicBetPlacedEvent>(packet);
      if (!events.length) return;
      applyPublicBets(events.filter(event => event && !eventAlreadySeen(event.event_id, seenEventIdsRef.current)));
    };

    const onPublicBetPlaced = (payload: PublicBetPlacedEvent) => onPublicBetBatch([payload]);

    const onWalletUpdate = (payload: WalletBalanceEvent) => {
      handleDurableEvent(payload, () => {
        updateSnapshot((current) => {
          if (!current || current.wallet.id !== payload.wallet_id) return current;
          if (payload.wallet_version < current.wallet.version) return current;
          return {
            ...current,
            wallet: {
              ...current.wallet,
              balance: payload.balance,
              version: payload.wallet_version,
            },
          };
        });
        if (payload.reason === "teen_patti_win" && payload.payout) {
          pushNotice("success", `Round payout: +${formatCoinAmount(payload.payout)}`);
          void recover("wallet-payout");
        }
        if (payload.reason === "teen_patti_refund" && payload.refund) {
          pushNotice("info", `Round refund: +${formatCoinAmount(payload.refund)}`);
          void recover("wallet-refund");
        }
      });
    };

    try {
      socket = getGameSocket("teen-patti");
      socket.on("connect", () => {
        setConnected(true);
        void recover("socket-connect");
      });
      socket.on("disconnect", onDisconnect);
      socket.on("platform.connected", onConnected);
      socket.on("platform.game.paused", onPlatformGameRefresh);
      socket.on("platform.game.resumed", onPlatformGameRefresh);
      socket.on("platform.game.availability_changed", onPlatformGameRefresh);
      socket.on("teen_patti.round.opened", onRoundOpened);
      socket.on("teen_patti.round.locked", onRoundLocked);
      socket.on("teen_patti.round.drawing", onRoundDrawing);
      socket.on("teen_patti.round.result", onRoundResult);
      socket.on("teen_patti.bet.accepted", onBetAccepted);
      socket.on("teen_patti.bet.placed", onPublicBetPlaced);
      socket.on("teen_patti.bet.placed.batch", onPublicBetBatch);
      socket.on("teen_patti.round.settled", onRoundRefresh);
      socket.on("teen_patti.round.closed", onRoundRefresh);
      socket.on("teen_patti.round.cancelled", onRoundRefresh);
      socket.on("teen_patti.round.refunded", onRoundRefresh);
      socket.on("wallet.balance.updated", onWalletUpdate);
      stopWatchingRestart = watchServerRestart(socket);
      socket.connect();
    } catch {
      // Socket callbacks own later transitions.
    }

    // Start the initial read without waiting for the next display frame.
    let disposed = false;
    queueMicrotask(() => {
      if (!disposed) void recover("initial");
    });

    const onVisibility = () => {
      if (document.visibilityState === "visible") void recover("visibility");
    };
    const onOnline = () => void recover("online");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") void recover("fallback");
    }, 20_000);

    return () => {
      mountedRef.current = false;
      recoveryQueuedReasonRef.current = null;
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.clearInterval(fallbackTimer);
      if (resultCloseTimerRef.current) window.clearTimeout(resultCloseTimerRef.current);
      if (socket) {
        stopWatchingRestart?.();
        socket.off("connect");
        socket.off("disconnect", onDisconnect);
        socket.off("platform.connected", onConnected);
        socket.off("platform.game.paused", onPlatformGameRefresh);
        socket.off("platform.game.resumed", onPlatformGameRefresh);
        socket.off("platform.game.availability_changed", onPlatformGameRefresh);
        socket.off("teen_patti.round.opened", onRoundOpened);
        socket.off("teen_patti.round.locked", onRoundLocked);
        socket.off("teen_patti.round.drawing", onRoundDrawing);
        socket.off("teen_patti.round.result", onRoundResult);
        socket.off("teen_patti.bet.accepted", onBetAccepted);
        socket.off("teen_patti.bet.placed", onPublicBetPlaced);
        socket.off("teen_patti.bet.placed.batch", onPublicBetBatch);
        socket.off("teen_patti.round.settled", onRoundRefresh);
        socket.off("teen_patti.round.closed", onRoundRefresh);
        socket.off("teen_patti.round.cancelled", onRoundRefresh);
        socket.off("teen_patti.round.refunded", onRoundRefresh);
        socket.off("wallet.balance.updated", onWalletUpdate);
        socket.disconnect();
      }
    };
  }, [openResultModal, pushNotice, recover, replayEarlyPublicBets, syncPendingBets, updateSnapshot]);

  const roundBetTotal = useMemo(() => {
    const roundId = snapshot?.round?.id;
    return snapshot?.my_bets.reduce(
      (sum, bet) => bet.round_id === roundId ? sum + BigInt(bet.amount) : sum,
      0n,
    ).toString() ?? "0";
  }, [snapshot?.my_bets, snapshot?.round?.id]);

  const optionBetTotals = useMemo(() => {
    const totals = new Map<string, bigint>();
    for (const bet of snapshot?.my_bets ?? []) {
      if (bet.round_id !== snapshot?.round?.id) continue;
      totals.set(bet.option.id, (totals.get(bet.option.id) ?? 0n) + BigInt(bet.amount));
    }
    return totals;
  }, [snapshot?.my_bets, snapshot?.round?.id]);

  const optionPotTotals = useMemo(() => {
    const totals = new Map<string, bigint>();
    for (const row of snapshot?.round?.option_pot_totals ?? []) {
      totals.set(row.option_id, BigInt(row.total_amount));
    }
    return totals;
  }, [snapshot?.round?.option_pot_totals]);

  const bettorsByOption = useMemo(() => {
    const grouped = new Map<string, PublicBetAggregate[]>();
    const roundId = snapshot?.round?.id;
    for (const bettor of snapshot?.round?.bettors ?? []) {
      if (bettor.round_id !== roundId) continue;
      const optionBettors = grouped.get(bettor.option_id);
      if (optionBettors) {
        optionBettors.push(bettor);
      } else {
        grouped.set(bettor.option_id, [bettor]);
      }
    }
    for (const optionBettors of grouped.values()) {
      optionBettors.sort((left, right) => {
        const leftTime = new Date(left.last_bet_at).getTime();
        const rightTime = new Date(right.last_bet_at).getTime();
        if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) {
          return rightTime - leftTime;
        }
        const leftAmount = parseCoinAmount(left.total_amount) ?? 0n;
        const rightAmount = parseCoinAmount(right.total_amount) ?? 0n;
        if (leftAmount !== rightAmount) return leftAmount > rightAmount ? -1 : 1;
        return left.user_id.localeCompare(right.user_id);
      });
    }
    return grouped as ReadonlyMap<string, PublicBetAggregate[]>;
  }, [snapshot?.round?.bettors, snapshot?.round?.id]);

  const playerCount = useMemo(() => {
    const aggregateCount = new Set(
      (snapshot?.round?.bettors ?? [])
        .filter((bettor) => bettor.round_id === snapshot?.round?.id)
        .map((bettor) => bettor.user_id),
    ).size;
    return Math.max(snapshot?.round?.player_count ?? 0, aggregateCount);
  }, [snapshot?.round?.bettors, snapshot?.round?.id, snapshot?.round?.player_count]);

  return {
    snapshot,
    loading,
    refreshing,
    pendingOptionIds,
    pendingOptionAmounts,
    pendingBetTotal,
    connected,
    serverOffsetMs,
    fatalError,
    notice: null as GameNotice,
    resultModalOpen,
    setResultModalOpen,
    roundBetTotal,
    optionBetTotals,
    optionPotTotals,
    bettorsByOption,
    playerCount,
    recover,
    placeBet,
  };
}

function formatCoinAmount(value: string): string {
  try {
    return `${BigInt(value).toLocaleString()} coins`;
  } catch {
    return `${value} coins`;
  }
}
