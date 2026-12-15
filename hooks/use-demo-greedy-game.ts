"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEMO_BOT_NAMES,
  DEMO_GREEDY_CATALOGS,
  payoutAmount,
  pickWeightedIndex,
  type DemoGreedyCatalog,
  type DemoGreedyKind,
  type DemoOption,
} from "@/lib/demo/demo-catalog";
import { fetchRemoteDemoCatalog } from "@/lib/demo/demo-remote-catalog";
import { createDemoWallet, DEMO_PLAYER, readDemoBalance, writeDemoBalance } from "@/lib/demo/demo-wallet";
import { showToast } from "@/lib/toast";
import type {
  GreedySnapshot,
  PlayerBet,
  PlayerIdentity,
  PublicBetAggregate,
  PublicOption,
  RecentRound,
  RoundResult,
  SnapshotRound,
  SpecialResult,
} from "@/types/greedy";

/** Demo special rounds per game: the corner label and the options that win. */
export type DemoSpecialType = "SALAD" | "PIZZA" | "FRUITS" | "JACKPOT";

const DEMO_SPECIALS: Partial<Record<DemoGreedyKind, Array<{ type: DemoSpecialType; label: string; side: "left" | "right"; group: (options: DemoOption[]) => DemoOption[] }>>> = {
  greedy: [
    { type: "SALAD", label: "Salad", side: "left", group: (options) => options.filter((option) => ["TOMATO", "CABBAGE", "CORN", "CARROT"].includes(option.code)) },
    { type: "PIZZA", label: "Pizza", side: "right", group: (options) => options.filter((option) => ["HOT_DOG", "KEBAB", "HAM", "STEAK"].includes(option.code)) },
  ],
  // Monk Wheel: the last option (Monkey Crown Gem) is the jackpot, the others are fruits.
  "greedy-classic": [
    { type: "FRUITS", label: "FRUITS", side: "left", group: (options) => [...options].sort((a, b) => a.display_order - b.display_order).slice(0, -1) },
    { type: "JACKPOT", label: "JACKPOT", side: "right", group: (options) => [...options].sort((a, b) => a.display_order - b.display_order).slice(-1) },
  ],
};

export function demoSpecialTypes(kind: DemoGreedyKind): DemoSpecialType[] {
  return (DEMO_SPECIALS[kind] ?? []).map((item) => item.type);
}

type BetLanding = {
  id: string;
  optionId: string;
  amount?: string;
  acceptedAt?: string;
  bettor?: PlayerIdentity;
  isMine?: boolean;
};

type Phase = "betting_open" | "betting_locked" | "drawing" | "result_revealed";

type EngineRound = {
  id: string;
  number: number;
  phase: Phase;
  phaseEndsAt: number;
  startedAt: number;
  winnerIndex: number | null;
  /** Special round: the whole group wins and the draw lands on a corner. */
  special: SpecialResult | null;
  slotIndex: number | null;
  drawingStartedAt: number | null;
  revealAt: number | null;
  payoutApplied: boolean;
  bettors: PublicBetAggregate[];
  myBets: PlayerBet[];
  nextFakeAt: number;
};

function publicOption(option: DemoOption): PublicOption {
  return {
    id: option.id,
    code: option.code,
    name: option.name,
    image_url: option.image_url,
    display_order: option.display_order,
    payout_numerator: option.payout_numerator,
    payout_denominator: option.payout_denominator,
    payout_multiplier: option.payout_multiplier,
    is_enabled: true,
  };
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function createRound(catalog: DemoGreedyCatalog, number: number, now: number): EngineRound {
  return {
    id: `demo-${catalog.kind}-${number}`,
    number,
    phase: "betting_open",
    phaseEndsAt: now + catalog.betting_duration_ms,
    startedAt: now,
    winnerIndex: null,
    special: null,
    slotIndex: null,
    drawingStartedAt: null,
    revealAt: null,
    payoutApplied: false,
    bettors: [],
    myBets: [],
    nextFakeAt: now + 700 + Math.floor(Math.random() * 800),
  };
}

function chooseWinner(catalog: DemoGreedyCatalog, round: EngineRound, forced: DemoSpecialType | null): void {
  const special = forced ? DEMO_SPECIALS[catalog.kind]?.find((item) => item.type === forced) : undefined;
  if (special) {
    round.winnerIndex = null;
    round.special = {
      type: special.type,
      label: special.label,
      side: special.side,
      winning_option_ids: special.group(catalog.options).map((option) => option.id),
    };
    return;
  }
  const winnerIndex = pickWeightedIndex(catalog.options.map((option) => option.weight));
  round.winnerIndex = winnerIndex;
  const winner = catalog.options[winnerIndex];
  if (catalog.slotMap && winner) {
    const slots = catalog.slotMap
      .map((code, index) => ({ code, index }))
      .filter((slot) => slot.code === winner.code);
    round.slotIndex = slots[Math.floor(Math.random() * slots.length)]?.index ?? 0;
  }
}

function addAggregate(
  round: EngineRound,
  identity: PlayerIdentity,
  optionId: string,
  amount: bigint,
  at: string,
): void {
  const existing = round.bettors.find(
    (bettor) => bettor.user_id === identity.user_id && bettor.option_id === optionId,
  );
  if (existing) {
    existing.total_amount = (BigInt(existing.total_amount) + amount).toString();
    existing.bet_count += 1;
    existing.last_bet_at = at;
    return;
  }
  round.bettors.push({
    ...identity,
    round_id: round.id,
    option_id: optionId,
    total_amount: amount.toString(),
    bet_count: 1,
    first_bet_at: at,
    last_bet_at: at,
  });
}

function buildRound(catalog: DemoGreedyCatalog, round: EngineRound): SnapshotRound {
  const options = catalog.options.map(publicOption);
  const special = round.special;
  const winner: PublicOption | null = special
    ? {
        id: `special:${special.type}`,
        code: special.type,
        name: special.label,
        image_url: null,
        display_order: 0,
        payout_numerator: "0",
        payout_denominator: "1",
      }
    : round.winnerIndex === null ? null : options[round.winnerIndex] ?? null;
  const winningIds = new Set(special ? special.winning_option_ids : winner ? [winner.id] : []);
  const revealAt = round.revealAt;
  const showDraw = round.phase === "drawing" || round.phase === "result_revealed";
  // Top 3 across every winning option, each at its own multiplier.
  const winnersByUser = new Map<string, { bettor: PublicBetAggregate; stake: bigint; payout: bigint; bets: number }>();
  for (const bettor of round.bettors) {
    if (!winningIds.has(bettor.option_id)) continue;
    const option = options.find((item) => item.id === bettor.option_id);
    if (!option) continue;
    const entry = winnersByUser.get(bettor.user_id) ?? { bettor, stake: 0n, payout: 0n, bets: 0 };
    entry.stake += BigInt(bettor.total_amount);
    entry.payout += payoutAmount(BigInt(bettor.total_amount), option.payout_numerator, option.payout_denominator);
    entry.bets += bettor.bet_count;
    winnersByUser.set(bettor.user_id, entry);
  }
  const result: RoundResult | null = winner && round.phase === "result_revealed" && revealAt
    ? {
        round_id: round.id,
        revealed_at: iso(revealAt),
        winning_option: winner,
        winning_option_index: round.winnerIndex ?? undefined,
        winning_slot_index: round.slotIndex ?? undefined,
        special,
        top_winners: [...winnersByUser.values()]
          .sort((left, right) => (right.payout > left.payout ? 1 : right.payout < left.payout ? -1 : 0))
          .slice(0, 3)
          .map((entry, index) => ({
            rank: index + 1,
            user_id: entry.bettor.user_id,
            display_name: entry.bettor.display_name,
            avatar_url: entry.bettor.avatar_url,
            winning_stake: entry.stake.toString(),
            total_payout: entry.payout.toString(),
            bet_count: entry.bets,
            first_bet_at: entry.bettor.first_bet_at,
          })),
      }
    : null;

  return {
    id: round.id,
    config_version_id: `demo-${catalog.kind}`,
    round_number: String(round.number),
    daily_round_number: round.number,
    status: round.phase,
    betting_duration_ms: catalog.betting_duration_ms,
    lock_duration_ms: catalog.lock_duration_ms,
    drawing_duration_ms: catalog.drawing_duration_ms,
    result_duration_ms: catalog.result_duration_ms,
    min_bet: catalog.min_bet,
    max_single_bet: catalog.max_single_bet,
    max_round_bet: catalog.max_round_bet,
    betting_started_at: iso(round.startedAt),
    betting_ends_at: iso(round.startedAt + catalog.betting_duration_ms),
    locked_at:
      round.phase !== "betting_open"
        ? iso(round.startedAt + catalog.betting_duration_ms)
        : null,
    lock_ends_at:
      round.phase === "betting_locked"
        ? iso(round.phaseEndsAt)
        : iso(round.startedAt + catalog.betting_duration_ms + catalog.lock_duration_ms),
    drawing_started_at: showDraw && round.drawingStartedAt ? iso(round.drawingStartedAt) : null,
    result_reveal_at: showDraw && revealAt ? iso(revealAt) : null,
    options,
    chip_values: catalog.chips,
    bettors: round.bettors.map((bettor) => ({ ...bettor })),
    winning_option_index: round.phase === "drawing" || round.phase === "result_revealed"
      ? round.winnerIndex
      : null,
    winning_slot_index: round.phase === "drawing" || round.phase === "result_revealed"
      ? round.slotIndex
      : null,
    special: showDraw ? special : null,
    result,
  };
}

function buildSnapshot(
  catalog: DemoGreedyCatalog,
  round: EngineRound,
  history: RecentRound[],
  balance: bigint,
  version: number,
): GreedySnapshot {
  const activeOptions = catalog.options.map(publicOption);
  return {
    server_time: new Date().toISOString(),
    game: { code: catalog.gameCode, name: catalog.gameName, status: "active" },
    runtime: { status: "running", revision: "demo" },
    slot_map: catalog.slotMap,
    active_config: {
      id: `demo-${catalog.kind}`,
      version: 1,
      betting_duration_ms: catalog.betting_duration_ms,
      lock_duration_ms: catalog.lock_duration_ms,
      drawing_duration_ms: catalog.drawing_duration_ms,
      result_duration_ms: catalog.result_duration_ms,
      min_bet: catalog.min_bet,
      max_single_bet: catalog.max_single_bet,
      max_round_bet: catalog.max_round_bet,
      options: activeOptions,
      chip_values: catalog.chips,
    },
    round: buildRound(catalog, round),
    wallet: createDemoWallet(balance, version),
    my_bets: round.myBets.map((bet) => ({ ...bet, option: { ...bet.option } })),
    recent_history: history,
  };
}

export function useDemoGreedyGame(kind: DemoGreedyKind) {
  const [catalog, setCatalog] = useState<DemoGreedyCatalog>(() => DEMO_GREEDY_CATALOGS[kind]);
  // Greedy Classic mirrors the admin-published config; wait for it (or its
  // failure) before starting the engine so the first round uses live values.
  const [catalogReady, setCatalogReady] = useState(kind !== "greedy-classic");
  const [snapshot, setSnapshot] = useState<GreedySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [betLandings, setBetLandings] = useState<BetLanding[]>([]);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [resultModalDisplayMs, setResultModalDisplayMs] = useState(catalog.result_duration_ms);

  const snapshotRef = useRef<GreedySnapshot | null>(null);
  const roundRef = useRef<EngineRound | null>(null);
  const historyRef = useRef<RecentRound[]>([]);
  const numberRef = useRef(1);
  const walletVersionRef = useRef(1);
  const revealedRef = useRef<string | null>(null);
  const landingTimersRef = useRef(new Set<number>());
  // Demo only: "next round = special", so testers need not wait a day.
  const forcedSpecialRef = useRef<DemoSpecialType | null>(null);
  const [forcedSpecial, setForcedSpecial] = useState<DemoSpecialType | null>(null);
  const triggerSpecial = useCallback((type: DemoSpecialType | null) => {
    forcedSpecialRef.current = type;
    setForcedSpecial(type);
  }, []);

  const publish = useCallback(() => {
    const round = roundRef.current;
    if (!round) return;
    const next = buildSnapshot(
      catalog,
      round,
      historyRef.current,
      readDemoBalance(),
      walletVersionRef.current,
    );
    snapshotRef.current = next;
    setSnapshot(next);
  }, [catalog]);

  const queueLanding = useCallback((landing: BetLanding) => {
    setBetLandings((current) => [...current, landing].slice(-24));
    const timer = window.setTimeout(() => {
      landingTimersRef.current.delete(timer);
      setBetLandings((current) => current.filter((item) => item.id !== landing.id));
    }, 1_350);
    landingTimersRef.current.add(timer);
  }, []);

  const settle = useCallback((round: EngineRound) => {
    if (round.payoutApplied || (round.winnerIndex === null && !round.special)) return;
    round.payoutApplied = true;
    const winners = round.special
      ? catalog.options.filter((option) => round.special!.winning_option_ids.includes(option.id))
      : [catalog.options[round.winnerIndex!]].filter((option): option is DemoOption => Boolean(option));
    if (!winners.length) return;
    // Each winning option pays its own multiplier on that option's stake.
    let payout = 0n;
    for (const winner of winners) {
      const stake = round.myBets.reduce(
        (total, bet) => (bet.option.id === winner.id ? total + BigInt(bet.amount) : total),
        0n,
      );
      if (stake > 0n) payout += payoutAmount(stake, winner.payout_numerator, winner.payout_denominator);
    }
    if (payout > 0n) {
      writeDemoBalance(readDemoBalance() + payout);
      walletVersionRef.current += 1;
      showToast("success", `Round payout: +${payout.toString()} coins`);
    }
    for (const bet of round.myBets) {
      const winner = winners.find((option) => option.id === bet.option.id);
      bet.settlement = {
        outcome: winner ? "won" : "lost",
        payout_amount: winner
          ? payoutAmount(BigInt(bet.amount), winner.payout_numerator, winner.payout_denominator).toString()
          : "0",
        settled_at: new Date().toISOString(),
      };
    }
  }, [catalog.options]);

  const advance = useCallback((now: number) => {
    const round = roundRef.current;
    if (!round || now < round.phaseEndsAt) return;
    if (round.phase === "betting_open") {
      round.phase = "betting_locked";
      round.phaseEndsAt = now + catalog.lock_duration_ms;
      return;
    }
    if (round.phase === "betting_locked") {
      chooseWinner(catalog, round, forcedSpecialRef.current);
      forcedSpecialRef.current = null;
      setForcedSpecial(null);
      round.phase = "drawing";
      round.drawingStartedAt = now;
      round.revealAt = now + catalog.drawing_duration_ms;
      round.phaseEndsAt = round.revealAt;
      return;
    }
    if (round.phase === "drawing") {
      settle(round);
      round.phase = "result_revealed";
      round.phaseEndsAt = now + catalog.result_duration_ms;
      if (revealedRef.current !== round.id) {
        revealedRef.current = round.id;
        setResultModalDisplayMs(catalog.result_duration_ms);
        setResultModalOpen(true);
      }
      return;
    }
    const finished = buildRound(catalog, round);
    historyRef.current = [
      {
        id: round.id,
        round_number: String(round.number),
        status: "settled",
        result_reveal_at: finished.result_reveal_at,
        closed_at: iso(now),
        result: finished.result,
      },
      ...historyRef.current,
    ].slice(0, 16);
    numberRef.current += 1;
    roundRef.current = createRound(catalog, numberRef.current, now);
    setResultModalOpen(false);
    setBetLandings([]);
  }, [catalog, settle]);

  const spawnFakeBet = useCallback((now: number) => {
    const round = roundRef.current;
    if (!round || round.phase !== "betting_open" || now < round.nextFakeAt) return;
    round.nextFakeAt = now + 900 + Math.floor(Math.random() * 900);
    if (round.bettors.length >= 10 || Math.random() < 0.25) return;
    const option = catalog.options[Math.floor(Math.random() * catalog.options.length)];
    const chip = catalog.chips[Math.floor(Math.random() * catalog.chips.length)];
    if (!option || !chip) return;
    const name = DEMO_BOT_NAMES[Math.floor(Math.random() * DEMO_BOT_NAMES.length)] ?? "Guest";
    const identity: PlayerIdentity = {
      user_id: `demo-bot-${name.toLowerCase()}`,
      display_name: name,
      avatar_url: null,
    };
    const at = iso(now);
    addAggregate(round, identity, option.id, BigInt(chip.amount), at);
    queueLanding({
      id: `fake-${round.id}-${now}`,
      optionId: option.id,
      amount: chip.amount,
      acceptedAt: at,
      bettor: identity,
      isMine: false,
    });
  }, [catalog.chips, catalog.options, queueLanding]);

  useEffect(() => {
    if (kind !== "greedy-classic") return;
    let cancelled = false;
    void fetchRemoteDemoCatalog(kind, DEMO_GREEDY_CATALOGS[kind]).then((remote) => {
      if (cancelled) return;
      if (remote) {
        setCatalog(remote);
        setResultModalDisplayMs(remote.result_duration_ms);
      }
      setCatalogReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [kind]);

  useEffect(() => {
    if (!catalogReady) return;
    const landingTimers = landingTimersRef.current;
    const initFrame = window.requestAnimationFrame(() => {
      const now = Date.now();
      numberRef.current = 1;
      historyRef.current = [];
      roundRef.current = createRound(catalog, 1, now);
      publish();
      setLoading(false);
    });

    const timer = window.setInterval(() => {
      const tick = Date.now();
      advance(tick);
      spawnFakeBet(tick);
      publish();
    }, 200);

    return () => {
      window.cancelAnimationFrame(initFrame);
      window.clearInterval(timer);
      for (const landingTimer of landingTimers) window.clearTimeout(landingTimer);
      landingTimers.clear();
    };
  }, [advance, catalog, catalogReady, publish, spawnFakeBet]);

  const placeBet = useCallback(async (
    option: PublicOption,
    amount: string,
    optionDisplayName = option.name,
  ) => {
    const round = roundRef.current;
    if (!round) {
      showToast("error", "No active round is available.");
      return false;
    }
    if (round.phase !== "betting_open" || Date.now() >= round.startedAt + catalog.betting_duration_ms) {
      showToast("info", "Betting is closed for this round.");
      return false;
    }
    let betAmount: bigint;
    try {
      betAmount = BigInt(amount);
    } catch {
      showToast("error", "This chip value is not valid.");
      return false;
    }
    if (betAmount < BigInt(catalog.min_bet) || betAmount > BigInt(catalog.max_single_bet)) {
      showToast("error", `Choose a chip between ${catalog.min_bet} and ${catalog.max_single_bet} coins.`);
      return false;
    }
    const exposure = round.myBets.reduce((total, bet) => total + BigInt(bet.amount), 0n);
    if (exposure + betAmount > BigInt(catalog.max_round_bet)) {
      showToast("error", "Round limit reached.");
      return false;
    }
    if (readDemoBalance() < betAmount) {
      showToast("error", "Not enough coins for this chip.");
      return false;
    }
    if (catalog.singleOptionPerRound) {
      const backed = round.myBets[0]?.option.id;
      if (backed && backed !== option.id) {
        showToast("info", "You can back only one Lucky 77 option per round.");
        return false;
      }
    }
    const catalogOption = catalog.options.find((item) => item.id === option.id);
    if (!catalogOption) {
      showToast("error", "This option is not available.");
      return false;
    }

    writeDemoBalance(readDemoBalance() - betAmount);
    walletVersionRef.current += 1;
    const acceptedAt = new Date().toISOString();
    const betId = `demo-bet-${round.id}-${round.myBets.length + 1}`;
    round.myBets.push({
      id: betId,
      round_id: round.id,
      amount: betAmount.toString(),
      accepted_at: acceptedAt,
      option: publicOption(catalogOption),
      settlement: null,
    });
    addAggregate(round, DEMO_PLAYER, option.id, betAmount, acceptedAt);
    queueLanding({
      id: betId,
      optionId: option.id,
      amount: betAmount.toString(),
      acceptedAt,
      bettor: DEMO_PLAYER,
      isMine: true,
    });
    publish();
    showToast("success", `${amount} coins placed on ${optionDisplayName}`);
    return true;
  }, [catalog, publish, queueLanding]);

  const recover = useCallback(async () => {
    publish();
  }, [publish]);

  const roundBetTotal = useMemo(() => {
    const roundId = snapshot?.round?.id;
    return snapshot?.my_bets.reduce(
      (sum, bet) => (bet.round_id === roundId ? sum + BigInt(bet.amount) : sum),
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

  const dismissWalletLock = useCallback(() => {}, []);

  return {
    snapshot,
    loading,
    refreshing: false,
    pendingOptionIds: new Set<string>() as ReadonlySet<string>,
    pendingOptionAmounts: new Map<string, bigint>() as ReadonlyMap<string, bigint>,
    pendingBetTotal: 0n,
    isPlacingBet: false,
    walletLockReason: null as string | null,
    dismissWalletLock,
    connected: true,
    serverOffsetMs: 0,
    fatalError: null as string | null,
    notice: null,
    resultModalOpen,
    resultModalDisplayMs,
    betLandings,
    setResultModalOpen,
    roundBetTotal,
    optionBetTotals,
    recover,
    placeBet,
    demoSpecials: demoSpecialTypes(kind),
    forcedSpecial,
    triggerSpecial,
  };
}
