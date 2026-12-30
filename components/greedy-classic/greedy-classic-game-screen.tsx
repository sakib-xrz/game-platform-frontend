"use client";

import { ChipPaletteProvider } from "@/components/chip-palette-context";
import clsx from "clsx";
import Link from "next/link";
import { CircleHelp, House, RefreshCw, Sparkles, Trophy, Users, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameLoadingScreen } from "@/components/game-loading-screen";
import { useGameBoot } from "@/components/game-boot-provider";
import { ClassicCenterDial } from "@/components/greedy-classic/classic-center-dial";
import { ClassicChipTray } from "@/components/greedy-classic/classic-chip-tray";
import { ClassicOptionCard } from "@/components/greedy-classic/classic-option-card";
import { ClassicRecentResults } from "@/components/greedy-classic/classic-recent-results";
import { ClassicResultModal } from "@/components/greedy-classic/classic-result-modal";
import { ClassicLeaderboardModal } from "@/components/greedy-classic/classic-leaderboard-modal";
import { ClassicTutorialGuide } from "@/components/greedy-classic/classic-tutorial-guide";
import { useCountdown, useCountdownActive } from "@/hooks/use-countdown";
import { useGameSound } from "@/hooks/use-game-sound";
import { useDemoGreedyGame } from "@/hooks/use-demo-greedy-game";
import { DemoSpecialControls } from "@/components/greedy/demo-special-controls";
import { useGreedyClassicGame } from "@/hooks/use-greedy-classic-game";
import { useGreedyDrawFocus } from "@/hooks/use-greedy-draw-focus";
import { specialCornerIndex, specialPresentation, winningOptionIds } from "@/lib/special-round";
import { formatCompactAmount, formatInteger, formatMultiplier } from "@/lib/format";
import { ClassicOptionArtwork, getClassicOptionDisplayName } from "@/lib/greedy-classic-art";
import { usePlayerHref } from "@/hooks/use-player-href";
import type { PublicBetAggregate, PublicOption } from "@/types/greedy";
import { sendGameClose, sendGameRecharge, onHostWalletUpdate } from "@/lib/game-bridge";

const LIVE_RESULT_SOUND_MAX_AGE_MS = 2_000;

const CLASSIC_OPTION_POSITIONS = [
  { left: 50, top: 12 },
  { left: 75.5, top: 22 },
  { left: 88.5, top: 43 },
  { left: 75.5, top: 64 },
  { left: 50, top: 74 },
  { left: 24.5, top: 64 },
  { left: 11.5, top: 43 },
  { left: 24.5, top: 22 },
] as const;

type ClassicScreenModel = ReturnType<typeof useGreedyClassicGame>;

export function GreedyClassicGameScreen() {
  const model = useGreedyClassicGame();
  const homeHref = usePlayerHref("/") ?? "/";
  return <GreedyClassicGameScreenView model={model} homeHref={homeHref} />;
}

export function DemoGreedyClassicGameScreen() {
  const model = useDemoGreedyGame("greedy-classic");
  return (
    <>
      <GreedyClassicGameScreenView model={model} homeHref="/demo" />
      <span className="demo-mode-badge">DEMO</span>
      <DemoSpecialControls
        types={model.demoSpecials}
        pending={model.forcedSpecial}
        onTrigger={model.triggerSpecial}
      />
    </>
  );
}

function GreedyClassicGameScreenView({
  model,
  homeHref,
}: {
  model: ClassicScreenModel;
  homeHref: string;
}) {
  const {
    snapshot,
    loading,
    refreshing,
    pendingOptionIds,
    pendingOptionAmounts,
    pendingBetTotal,
    connected,
    serverOffsetMs,
    fatalError,
    resultModalOpen,
    resultModalDisplayMs,
    betLandings,
    setResultModalOpen,
    roundBetTotal,
    optionBetTotals,
    recover,
    placeBet,
  } = model;
  const { bootGame, hideBoot } = useGameBoot();
  const { soundEnabled, toggleSound, playSound } = useGameSound();
  const [selectedChip, setSelectedChip] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<"guide" | "odds" | "rules">("guide");
  const [tutorialActive, setTutorialActive] = useState(false);
  const helpCloseRef = useRef<HTMLButtonElement>(null);
  const holdHomeRef = useRef<HTMLAnchorElement>(null);
  const holdRetryRef = useRef<HTMLButtonElement>(null);
  const previousStatusRef = useRef<string | null>(null);
  const soundedResultRoundRef = useRef<string | null>(null);
  const previousDrawingFocusRef = useRef(-1);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const seen = localStorage.getItem("monkey_wheel_tutorial_done");
      if (!seen && snapshot?.round?.status === "betting_open") {
        setTutorialActive(true);
      }
    }
  }, [snapshot?.round?.status]);

  const handleDismissTutorial = useCallback(() => {
    setTutorialActive(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("monkey_wheel_tutorial_done", "true");
    }
  }, []);

  const handleStartTutorial = useCallback(() => {
    setHelpOpen(false);
    setTutorialActive(true);
  }, []);

  useEffect(() => {
    if (snapshot || fatalError) hideBoot();
  }, [fatalError, hideBoot, snapshot]);

  useEffect(() => {
    return onHostWalletUpdate(() => {
      void recover();
    });
  }, [recover]);

  const chips = useMemo(
    () =>
      (
        snapshot?.round?.chip_values ??
        snapshot?.active_config?.chip_values ??
        []
      )
        .filter((chip) => chip.is_enabled !== false)
        .sort((left, right) => left.display_order - right.display_order),
    [snapshot?.active_config?.chip_values, snapshot?.round?.chip_values],
  );
  const options = useMemo(
    () =>
      [...(snapshot?.round?.options ?? snapshot?.active_config?.options ?? [])]
        .filter((option) => option.is_enabled !== false)
        .sort((left, right) => left.display_order - right.display_order),
    [snapshot?.active_config?.options, snapshot?.round?.options],
  );

  const disabledChipAmounts = useMemo(() => {
    const disabled = new Set<string>();
    if (!snapshot?.round) return disabled;
    const balance = BigInt(snapshot.wallet.balance) - pendingBetTotal;
    const exposure = BigInt(roundBetTotal) + pendingBetTotal;
    const minBet = BigInt(snapshot.round.min_bet);
    const maxSingleBet = BigInt(snapshot.round.max_single_bet);
    const maxRoundBet = BigInt(snapshot.round.max_round_bet);

    for (const chip of chips) {
      const amount = BigInt(chip.amount);
      if (
        amount < minBet ||
        amount > maxSingleBet ||
        amount > balance ||
        exposure + amount > maxRoundBet
      ) {
        disabled.add(chip.amount);
      }
    }
    return disabled;
  }, [chips, pendingBetTotal, roundBetTotal, snapshot]);

  const effectiveSelectedChip = chips.some(
    (chip) =>
      chip.amount === selectedChip && !disabledChipAmounts.has(chip.amount),
  )
    ? selectedChip
    : (chips.find((chip) => !disabledChipAmounts.has(chip.amount))?.amount ??
      "");
  const optimisticWallet = snapshot
    ? BigInt(snapshot.wallet.balance) > pendingBetTotal
      ? BigInt(snapshot.wallet.balance) - pendingBetTotal
      : 0n
    : 0n;
  const optimisticSelection = BigInt(roundBetTotal) + pendingBetTotal;
  const isDrawing = snapshot?.round?.status === "drawing";
  const drawingMs = useCountdown(
    isDrawing ? snapshot?.round?.result_reveal_at : null,
    serverOffsetMs,
  );
  const bettingOpen = useCountdownActive(
    snapshot?.round?.status === "betting_open"
      ? snapshot.round.betting_ends_at
      : null,
    serverOffsetMs,
  );
  const winnerId = snapshot?.round?.result?.winning_option.id ?? null;
  // Special round (FRUITS/JACKPOT): the whole group wins and the draw lands
  // on that corner label. JACKPOT's group is only Monkey Crown Gem.
  const roundSpecial =
    snapshot?.round?.result?.special ?? snapshot?.round?.special ?? null;
  const winnerIds = useMemo(
    () => winningOptionIds(snapshot?.round?.result),
    [snapshot?.round?.result],
  );
  const drawingFocusIndex = useGreedyDrawFocus({
    specialSide: roundSpecial?.side ?? null,
    isDrawing,
    optionCount: options.length,
    durationMs:
      snapshot?.round?.drawing_duration_ms ??
      snapshot?.active_config?.drawing_duration_ms ??
      3_000,
    drawingMs,
    winningOptionIndex: snapshot?.round?.winning_option_index,
    winnerId,
    options,
    drawingStartedAt: snapshot?.round?.drawing_started_at,
    resultRevealAt: snapshot?.round?.result_reveal_at,
    serverOffsetMs,
  });

  useEffect(() => {
    const status = snapshot?.round?.status ?? null;
    if (
      status === "betting_locked" &&
      previousStatusRef.current === "betting_open"
    ) {
      playSound("lock");
    }
    previousStatusRef.current = status;
  }, [playSound, snapshot?.round?.status]);

  useEffect(() => {
    if (
      drawingFocusIndex >= 0 &&
      previousDrawingFocusRef.current !== drawingFocusIndex
    ) {
      playSound("tick");
    }
    previousDrawingFocusRef.current = drawingFocusIndex;
  }, [drawingFocusIndex, playSound]);

  useEffect(() => {
    const result = snapshot?.round?.result;
    const resultRoundId = result?.round_id;
    if (!resultRoundId || soundedResultRoundRef.current === resultRoundId) {
      return;
    }
    soundedResultRoundRef.current = resultRoundId;
    const revealedAtMs = result.revealed_at
      ? new Date(result.revealed_at).getTime()
      : Number.NaN;
    const resultAgeMs = Number.isFinite(revealedAtMs)
      ? Math.max(0, Date.now() + serverOffsetMs - revealedAtMs)
      : 0;
    if (resultAgeMs > LIVE_RESULT_SOUND_MAX_AGE_MS) return;
    const playerWon = [...winningOptionIds(result)].some(
      (winningOptionId) =>
        (optionBetTotals.get(winningOptionId) ?? 0n) > 0n ||
        (pendingOptionAmounts.get(winningOptionId) ?? 0n) > 0n,
    );
    playSound(playerWon ? "win" : "lose");
  }, [
    optionBetTotals,
    pendingOptionAmounts,
    playSound,
    serverOffsetMs,
    snapshot?.round?.result,
  ]);

  const handleChipSelect = useCallback(
    (amount: string) => {
      setSelectedChip(amount);
      playSound("chip");
    },
    [playSound],
  );

  const handlePlaceBet = useCallback(
    async (option: PublicOption, amount: string) => {
      if (tutorialActive) handleDismissTutorial();
      const accepted = await placeBet(
        option,
        amount,
        getClassicOptionDisplayName(
          option.code,
          option.name,
          option.image_url,
        ),
      );
      if (accepted) playSound("bet");
    },
    [handleDismissTutorial, placeBet, playSound, tutorialActive],
  );

  const bettorsByOption = useMemo(() => {
    const grouped = new Map<string, PublicBetAggregate[]>();
    for (const bettor of snapshot?.round?.bettors ?? []) {
      const group = grouped.get(bettor.option_id) ?? [];
      group.push(bettor);
      grouped.set(bettor.option_id, group);
    }
    for (const group of grouped.values()) {
      group.sort(
        (left, right) =>
          new Date(right.last_bet_at).getTime() -
          new Date(left.last_bet_at).getTime(),
      );
    }
    return grouped;
  }, [snapshot?.round]);

  const joinedPlayerCount = useMemo(() => {
    const ids = new Set<string>();
    for (const bettor of snapshot?.round?.bettors ?? []) {
      ids.add(bettor.user_id);
    }
    return ids.size;
  }, [snapshot?.round?.bettors]);

  const canBet =
    snapshot?.game.status === "active" &&
    snapshot?.round?.status === "betting_open" &&
    bettingOpen &&
    Boolean(effectiveSelectedChip);
  const runtimeHeld = snapshot?.runtime.status !== "running";
  const roundStillFinishing = Boolean(
    snapshot?.round && snapshot.round.status !== "closed",
  );
  const gameUnavailable = Boolean(
    snapshot && snapshot.game.status !== "active",
  );
  const operatorHeld = runtimeHeld || gameUnavailable;
  const finishingHeldRound = Boolean(operatorHeld && roundStillFinishing);
  const fullHold = Boolean(operatorHeld && !roundStillFinishing);
  const fullHoldVisible = fullHold && !resultModalOpen;
  const helpVisible = helpOpen && !resultModalOpen && !fullHoldVisible;

  useEffect(() => {
    if (!helpVisible) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    helpCloseRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelpOpen(false);
      if (event.key === "Tab") {
        event.preventDefault();
        helpCloseRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [helpVisible]);

  useEffect(() => {
    if (!fullHoldVisible) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    const frame = window.requestAnimationFrame(() =>
      holdHomeRef.current?.focus(),
    );
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      if (event.shiftKey && document.activeElement === holdHomeRef.current) {
        event.preventDefault();
        holdRetryRef.current?.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === holdRetryRef.current
      ) {
        event.preventDefault();
        holdHomeRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [fullHoldVisible]);

  if (loading && !snapshot) {
    return (
      <>
        <div className="mobile-canvas game-boot-underlay" aria-hidden="true" />
        {!bootGame ? <GameLoadingScreen game="greedy-classic" overlay /> : null}
      </>
    );
  }

  if (!snapshot && fatalError) {
    return (
      <main className="mobile-canvas gc-shell gc-shell--centered safe-top safe-bottom">
        <section className="gc-fatal" role="alert">
          <span className="gc-fatal__art" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/greedy-classic/pause-platter.webp" alt="" />
          </span>
          <small>Monkey Wheel</small>
          <h1>Game unavailable</h1>
          <p>{fatalError}</p>
          <div>
            <Link href={homeHref}>Back to games</Link>
            <button type="button" onClick={() => void recover()}>
              Retry
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (!snapshot) {
    return <GameLoadingScreen game="greedy-classic" overlay />;
  }

  const recentHistory =
    snapshot.round?.result?.winning_option &&
    !snapshot.recent_history.some((item) => item.id === snapshot.round?.id)
      ? [
          {
            id: snapshot.round.id,
            round_number: snapshot.round.round_number,
            status: snapshot.round.status,
            result_reveal_at: snapshot.round.result_reveal_at,
            closed_at: null,
            result: snapshot.round.result,
          },
          ...snapshot.recent_history,
        ]
      : snapshot.recent_history;

  const specialRevealed = Boolean(snapshot.round?.result?.special && !isDrawing);
  const cornerClass = (side: "left" | "right") =>
    clsx(
      drawingFocusIndex === specialCornerIndex(Math.min(options.length, 8), side) &&
        "gc-kiosk--highlighted",
      specialRevealed &&
        snapshot.round?.result?.special?.side === side &&
        "gc-kiosk--special-win",
    );

  return (
    <ChipPaletteProvider chips={chips}>
    <main data-game-shell className="mobile-canvas gc-shell">
      <header className="gc-toolbar safe-top">
        <nav aria-label="Game controls" className="gc-toolbar__controls">
          <Link
            href={homeHref}
            className="gc-toolbar__button"
            aria-label="Home"
            onClick={() => {
              sendGameClose();
            }}
          >
            <House aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="gc-toolbar__button gc-toolbar__button--leaderboard"
            aria-label="Today's Leaderboard"
            title="Today's Top 10 Winners"
            onClick={() => setLeaderboardOpen(true)}
          >
            <Trophy aria-hidden="true" />
          </button>
          <button
            type="button"
            className="gc-toolbar__button"
            aria-label={soundEnabled ? "Mute sound" : "Enable sound"}
            title={soundEnabled ? "Mute game sounds" : "Enable game sounds"}
            aria-pressed={soundEnabled}
            onClick={toggleSound}
          >
            {soundEnabled ? (
              <Volume2 aria-hidden="true" />
            ) : (
              <VolumeX aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="gc-toolbar__button gc-toolbar__button--help"
            aria-label="How to play"
            title="Game rules & tutorial"
            onClick={() => setHelpOpen(true)}
          >
            <CircleHelp aria-hidden="true" />
          </button>
        </nav>

        <div className="gc-toolbar__status">
          <span
            className={clsx(
              "gc-toolbar__button gc-toolbar__button--players",
              betLandings.some((l) => !l.isMine) && "gc-toolbar__button--pulse",
            )}
            aria-label={`${joinedPlayerCount} players in this round`}
            title="Players who joined this round"
          >
            <Users aria-hidden="true" />
            <strong className="gc-toolbar__players-count">{joinedPlayerCount}</strong>
          </span>

          <div
            className="gc-toolbar__wallet cursor-pointer transition-transform active:scale-95"
            onClick={() => sendGameRecharge()}
            role="button"
            tabIndex={0}
            title="Recharge / Add Coins"
            aria-label={`${formatInteger(optimisticWallet)} coins available`}
          >
            <i className={connected ? "is-online" : ""} aria-hidden="true" />
            <span>
              <small>{connected ? "Coins" : "Reconnecting"}</small>
              <strong>{formatInteger(optimisticWallet)}</strong>
            </span>
          </div>
        </div>
      </header>

      {!connected ? (
        <div className="gc-connection-note" role="status">
          Live updates are reconnecting. Bets still use the secure game API.
        </div>
      ) : null}

      {finishingHeldRound ? (
        <div className="gc-pause-note" role="status">
          {gameUnavailable ? "Table unavailable" : "Paused by the operator"}
          {" · this round will finish safely"}
        </div>
      ) : null}

      <section className="gc-arena" aria-label="Monkey Wheel betting board">
        <span className="gc-arena__rays" aria-hidden="true" />
        <svg
          className="gc-arena__spokes"
          viewBox="0 0 713 860"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {CLASSIC_OPTION_POSITIONS.map((position) => (
            <line
              key={`${position.left}-${position.top}`}
              className="gc-arena__spoke"
              x1="356.5"
              y1="369.8"
              x2={(position.left / 100) * 713}
              y2={(position.top / 100) * 860}
            />
          ))}
        </svg>

        {options.slice(0, 8).map((option, index) => {
          const position =
            CLASSIC_OPTION_POSITIONS[index] ?? CLASSIC_OPTION_POSITIONS[0];
          return (
            <ClassicOptionCard
              key={option.id}
              option={option}
              left={position.left}
              top={position.top}
              myBet={(
                (optionBetTotals.get(option.id) ?? 0n) +
                (pendingOptionAmounts.get(option.id) ?? 0n)
              ).toString()}
              winner={winnerIds.has(option.id)}
              drawingHighlighted={drawingFocusIndex === index}
              disabled={!canBet}
              busy={pendingOptionIds.has(option.id)}
              bettors={bettorsByOption.get(option.id) ?? []}
              landings={betLandings.filter(
                (landing) => landing.optionId === option.id,
              )}
              onPress={() =>
                void handlePlaceBet(option, effectiveSelectedChip)
              }
            />
          );
        })}

        <ClassicCenterDial
          round={snapshot.round}
          serverOffsetMs={serverOffsetMs}
        />

        <div className={clsx("gc-kiosk gc-kiosk--salad", cornerClass("left"))} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/greedy-classic/salad.webp" alt="" />
          <span>FRUITS</span>
        </div>
        <div className={clsx("gc-kiosk gc-kiosk--pizza", cornerClass("right"))} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/greedy-classic/pizza.webp" alt="" />
          <span>JACKPOT</span>
        </div>
        {specialRevealed && snapshot.round?.result?.special ? (
          <span className="sr-only" role="status">
            {snapshot.round.result.special.type === "JACKPOT"
              ? "JACKPOT round! Monkey Crown Gem wins"
              : `${specialPresentation("greedy-classic", snapshot.round.result.special).label} round! All ${snapshot.round.result.special.winning_option_ids.length} fruits win`}
          </span>
        ) : null}

        {isDrawing ? (
          <span className="gc-arena__draw-dimmer" aria-hidden="true" />
        ) : null}
      </section>

      <section className="gc-deck">
        <div className="gc-deck__metrics">
          <button
            type="button"
            onClick={() => void recover()}
            aria-label="Refresh game state"
            className="gc-deck__refresh"
          >
            <RefreshCw
              className={refreshing ? "animate-spin" : ""}
              aria-hidden="true"
            />
          </button>
          <span>
            <small>
              {snapshot.round
                ? `Round ${snapshot.round.round_number}`
                : "Next round"}
            </small>
            <strong>{connected ? "Live" : "Syncing"}</strong>
          </span>
          <span>
            <small>Your selection</small>
            <strong>{formatCompactAmount(optimisticSelection)}</strong>
          </span>
        </div>

        <ClassicRecentResults history={recentHistory} />

        <ClassicChipTray
          chips={chips}
          selected={effectiveSelectedChip}
          onChange={handleChipSelect}
          disabled={
            snapshot.game.status !== "active" ||
            !snapshot.round ||
            snapshot.round.status !== "betting_open" ||
            !bettingOpen
          }
          disabledAmounts={disabledChipAmounts}
        />
      </section>

      {fullHoldVisible ? (
        <section
          className="gc-hold"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gc-hold-title"
          aria-describedby="gc-hold-description"
        >
          <span className="gc-hold__glow" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/greedy-classic/pause-platter.webp" alt="" />
          <small>Monkey Wheel</small>
          <h1 id="gc-hold-title">
            {gameUnavailable ? "Temporarily unavailable" : "Game is paused"}
          </h1>
          <p id="gc-hold-description">
            {gameUnavailable
              ? "The operator has temporarily closed this table. Your wallet remains safe."
              : "No new round will start until the operator resumes the game. Your wallet remains safe."}
          </p>
          <div>
            <Link ref={holdHomeRef} href={homeHref}>
              Back to games
            </Link>
            <button
              ref={holdRetryRef}
              type="button"
              onClick={() => void recover()}
            >
              Check again
            </button>
          </div>
        </section>
      ) : null}

      {helpVisible ? (
        <div
          className="gc-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gc-help-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHelpOpen(false);
          }}
        >
          <section className="gc-help">
            <button
              ref={helpCloseRef}
              type="button"
              className="gc-help__close"
              onClick={() => setHelpOpen(false)}
              aria-label="Close instructions"
            >
              <X aria-hidden="true" />
            </button>
            <span aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/greedy-classic/center-wheel-hub.webp" alt="" />
            </span>
            <small>Monkey Wheel</small>
            <h2 id="gc-help-title">Game Guide</h2>

            <button
              type="button"
              className="gc-help__tutorial-trigger"
              onClick={handleStartTutorial}
            >
              <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>Watch Interactive Hand Tutorial</span>
            </button>

            <div className="gc-help__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={helpTab === "guide"}
                className={clsx(helpTab === "guide" && "is-active")}
                onClick={() => setHelpTab("guide")}
              >
                How to Bet
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={helpTab === "odds"}
                className={clsx(helpTab === "odds" && "is-active")}
                onClick={() => setHelpTab("odds")}
              >
                Multiplier Odds
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={helpTab === "rules"}
                className={clsx(helpTab === "rules" && "is-active")}
                onClick={() => setHelpTab("rules")}
              >
                Rules
              </button>
            </div>

            {helpTab === "guide" ? (
              <ol className="gc-help__list">
                <li>
                  <strong>1. Pick Your Coin</strong>
                  <span>Select any coin value (10 to 5,000) from the gold bottom tray.</span>
                </li>
                <li>
                  <strong>2. Tap to Place Bets</strong>
                  <span>Tap on Banana, Coconut, Pineapple or any fruit before the wheel timer hits 0s.</span>
                </li>
                <li>
                  <strong>3. Multiple Bets Allowed</strong>
                  <span>You can place coins on multiple items in the same round to increase your winning odds!</span>
                </li>
                <li>
                  <strong>4. Instant Payout</strong>
                  <span>When the light ring stops on your fruit, you win instant multiplier coins!</span>
                </li>
              </ol>
            ) : null}

            {helpTab === "odds" ? (
              <div className="gc-help__odds-grid">
                {options.map((option, index) => {
                  const displayName = getClassicOptionDisplayName(
                    option.code,
                    option.name,
                    option.image_url,
                  );
                  const isJackpot =
                    options.length % 2 === 1 && index === options.length - 1;
                  return (
                    <div
                      key={option.id}
                      className={clsx(
                        "gc-help__odds-card",
                        isJackpot && "gc-help__odds-card--jackpot",
                      )}
                    >
                      <span className="gc-help__odds-name">
                        <ClassicOptionArtwork
                          imageUrl={option.image_url}
                          code={option.code}
                          name={displayName}
                          className="gc-help__odds-art"
                        />
                        {displayName}
                      </span>
                      <strong>
                        Win{" "}
                        {option.payout_multiplier ||
                          formatMultiplier(
                            option.payout_numerator,
                            option.payout_denominator,
                          )}
                      </strong>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {helpTab === "rules" ? (
              <div className="gc-help__rules-card">
                <p>
                  <strong>Secured Fair Play:</strong> Every draw is cryptographically calculated on the game server.
                </p>
                <p>
                  <strong>Instant Settlements:</strong> Winnings are automatically added to your wallet balance within milliseconds of round reveal.
                </p>
                <p>
                  <strong>Transparent Outcomes:</strong> Check recent round history chips directly below the betting board.
                </p>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      <ClassicTutorialGuide
        active={tutorialActive && canBet}
        onDismiss={handleDismissTutorial}
      />

      <ClassicResultModal
        snapshot={snapshot}
        open={resultModalOpen}
        displayDurationMs={resultModalDisplayMs}
        onClose={() => setResultModalOpen(false)}
      />

      <ClassicLeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        currentUserId={snapshot.wallet?.user_id}
        playSound={playSound}
      />
    </main>
    </ChipPaletteProvider>
  );
}
