"use client";

import clsx from "clsx";
import type { CSSProperties } from "react";
import { BettorAvatarScatter } from "@/components/greedy/bettor-avatar-scatter";
import type { BetLanding } from "@/hooks/use-greedy-game";
import { useChipTheme } from "@/components/chip-palette-context";
import {
  ClassicOptionArtwork,
  getClassicOptionDisplayName,
} from "@/lib/greedy-classic-art";
import { CLASSIC_AVATAR_BOUNDS } from "@/lib/bettor-avatar-layout";
import { formatInteger, formatMultiplier } from "@/lib/format";
import type { PublicBetAggregate, PublicOption } from "@/types/greedy";

function multiplierFor(option: PublicOption): string {
  return (
    option.payout_multiplier ||
    formatMultiplier(option.payout_numerator, option.payout_denominator)
  );
}

export function ClassicOptionCard({
  option,
  left,
  top,
  myBet,
  winner,
  drawingHighlighted = false,
  disabled,
  busy,
  bettors,
  landings = [],
  onPress,
}: {
  option: PublicOption;
  left: number;
  top: number;
  myBet: string;
  winner: boolean;
  drawingHighlighted?: boolean;
  disabled: boolean;
  busy: boolean;
  bettors: PublicBetAggregate[];
  landings?: BetLanding[];
  onPress: () => void;
}) {
  const chipTheme = useChipTheme();
  const hasBet = BigInt(myBet || "0") > 0n;
  const multiplier = multiplierFor(option);
  const displayName = getClassicOptionDisplayName(
    option.code,
    option.name,
    option.image_url,
  );
  const details = [
    hasBet ? `your bet is ${formatInteger(myBet)} coins` : null,
    winner ? "winning option" : null,
    drawingHighlighted ? "currently highlighted during the draw" : null,
    disabled ? "betting unavailable" : null,
    busy ? "bet confirmation in progress" : null,
    bettors.length
      ? `${bettors.length} ${bettors.length === 1 ? "player has" : "players have"} selected this option`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

  return (
    <div
      className={clsx(
        "gc-option-wrap",
        hasBet && "gc-option-wrap--selected",
        winner && "gc-option-wrap--winner",
        drawingHighlighted && "gc-option-wrap--drawing",
        busy && "gc-option-wrap--busy",
        landings.length > 0 && "gc-option-wrap--flying-landing",
      )}
      style={
        {
          "--gc-option-left": `${left}%`,
          "--gc-option-top": `${top}%`,
          zIndex:
            landings.length > 0
              ? 65
              : drawingHighlighted
                ? 30
                : winner
                  ? 29
                  : hasBet
                    ? 20
                    : 10,
        } as React.CSSProperties
      }
    >
      <button
        type="button"
        className="gc-option"
        disabled={disabled}
        onClick={onPress}
        aria-label={`Bet on ${displayName}, win ${multiplier}${details ? `; ${details}` : ""}`}
      >
        <span className="gc-option__shine" aria-hidden="true" />
        {winner ? (
          <span className="gc-option__winner-badge">Winner</span>
        ) : null}

        {landings.map((landing, index) => {
          const theme = chipTheme(landing.amount, index);
          const isBot = !landing.isMine;
          // Bot bet: flow smoothly from top-left players icon in toolbar (~31.8cqw X, ~ -7.5cqw Y)
          // Player's own bet: flow from bottom chip tray (~50cqw X, ~122cqw Y)
          const sourceX = isBot ? 31.8 : 50;
          const sourceY = isBot ? -7.5 : 122;
          const targetX = left;
          const targetY = top * 1.20617;
          const flyDx = sourceX - targetX;
          const flyDy = sourceY - targetY;
          const jitterX = ((index % 3) - 1) * 2.2;

          return (
            <span
              key={landing.id}
              className="gc-option__coin-landing"
              style={
                {
                  "--chip-rim": theme.rim,
                  "--chip-core": theme.core,
                  "--chip-ink": theme.ink,
                  "--fly-dx": `${flyDx.toFixed(2)}cqw`,
                  "--fly-dy": `${flyDy.toFixed(2)}cqw`,
                  "--landing-x": `${jitterX.toFixed(2)}cqw`,
                } as CSSProperties
              }
              aria-hidden="true"
            >
              <span className="gc-option__flying-chip">
                <span className="gc-option__flying-chip-rim" />
                <span className="gc-option__flying-chip-face">
                  {formatInteger(landing.amount)}
                </span>
              </span>
              <span className="gc-option__impact-ripple" />
              <span className="gc-option__impact-floater">
                +{formatInteger(landing.amount)}
              </span>
            </span>
          );
        })}

        <span className="gc-option__art" aria-hidden="true">
          <ClassicOptionArtwork
            imageUrl={option.image_url}
            code={option.code}
            name={displayName}
            className="gc-option__image"
          />
        </span>

        <span className="gc-option__payout">Win {multiplier}</span>
        {hasBet ? (
          <span className="gc-option__mine">
            You <b>{formatInteger(myBet)}</b>
          </span>
        ) : null}
      </button>

      <BettorAvatarScatter
        optionId={option.id}
        bettors={bettors}
        bounds={CLASSIC_AVATAR_BOUNDS}
        containerClassName="gc-option__bettors"
        avatarClassName="gc-option__bettor-avatar"
        slotClassName="gc-option__bettor-slot"
      />
    </div>
  );
}
