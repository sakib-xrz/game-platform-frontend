"use client";

import clsx from "clsx";
import type { CSSProperties } from "react";
import { BettorAvatarScatter } from "@/components/greedy/bettor-avatar-scatter";
import type { BetLanding } from "@/hooks/use-greedy-game";
import { useChipTheme } from "@/components/chip-palette-context";
import { getOptionDisplayName, OptionArtwork } from "@/lib/option-art";
import { GREEDY_AVATAR_BOUNDS } from "@/lib/bettor-avatar-layout";
import { formatInteger, formatMultiplier } from "@/lib/format";
import type { PublicBetAggregate, PublicOption } from "@/types/greedy";

function optionMultiplier(option: PublicOption): string {
  if (option.payout_multiplier) return option.payout_multiplier;
  return formatMultiplier(option.payout_numerator, option.payout_denominator);
}

export function BetOptionNode({
  option,
  left,
  top,
  myBet,
  pendingBet = "0",
  winner,
  drawingHighlighted,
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
  pendingBet?: string;
  winner: boolean;
  drawingHighlighted?: boolean;
  disabled: boolean;
  busy: boolean;
  bettors: PublicBetAggregate[];
  landings?: BetLanding[];
  onPress: () => void;
}) {
  const chipTheme = useChipTheme();
  const confirmedAmount = BigInt(myBet || "0");
  const pendingAmount = BigInt(pendingBet || "0");
  const hasBet = confirmedAmount > 0n;
  const isPending = busy || pendingAmount > 0n;
  const multiplier = optionMultiplier(option);
  const displayName = getOptionDisplayName(option.code, option.name);
  const accessibilityDetails = [
    hasBet ? `your bet is ${formatInteger(myBet)} coins` : null,
    isPending
      ? pendingAmount > 0n
        ? `placing bet of ${formatInteger(pendingAmount.toString())} coins`
        : "placing bet"
      : null,
    winner
      ? "winning option"
      : drawingHighlighted
        ? "currently highlighted during the draw"
        : null,
    disabled ? "betting unavailable" : null,
    bettors.length
      ? `${bettors.length} ${bettors.length === 1 ? "player has" : "players have"} selected this option`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

  return (
    <div
      className={clsx(
        "option-node-wrap",
        winner && "option-node--winner",
        drawingHighlighted && "option-node--drawing-highlight",
        hasBet && "option-node--has-bet",
        isPending && "option-node--busy",
        landings.length > 0 && "option-node--flying-landing",
      )}
      style={
        {
          left: `${left}%`,
          top: `${top}%`,
          // Ring position relative to the hub (41.43%): +1 for the top node,
          // -1 for the bottom one. Lets CSS pinch the ring vertically in
          // short webviews so it clears the toolbar.
          "--node-pinch": ((41.428571 - top) / 23.035714).toFixed(4),
          zIndex:
            landings.length > 0
              ? 45
              : drawingHighlighted
                ? 38
                : winner
                  ? // Several winners (special rounds): a lower node sits above
                    // the one up-right of it, so every "Win" badge stays visible.
                    40 + Math.min(4, Math.floor(top / 15))
                  : isPending
                    ? 27
                    : hasBet
                      ? 25
                      : 20,
        } as CSSProperties
      }
    >
      <button
        type="button"
        className="option-node"
        onClick={() => {
          if (!disabled) {
            onPress();
          }
        }}
        disabled={disabled}
        aria-busy={isPending || undefined}
        aria-label={`Bet on ${displayName}, ${multiplier}${accessibilityDetails ? `; ${accessibilityDetails}` : ""}`}
      >
        {winner && <span className="option-node__badge">Win</span>}

        {landings.map((landing, index) => {
          const theme = chipTheme(landing.amount, index);
          const isBot = !landing.isMine;
          // Bot bet: flow smoothly from top-left players icon (~31.45% X, ~6.55cqw Y)
          // Player's own bet: flow from bottom chip tray (~50% X, ~125cqw Y)
          const sourceX = isBot ? 31.45 : 50;
          const sourceY = isBot ? 6.55 : 125;
          const targetX = left;
          const targetY = top * 1.35266;
          const flyDx = sourceX - targetX;
          const flyDy = sourceY - targetY;
          const jitterX = ((index % 3) - 1) * 2.2;

          return (
            <span
              key={landing.id}
              className="option-node__coin-landing"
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
              <span className="player-avatar__coin">
                <span className="player-avatar__coin-rim" />
                <span className="player-avatar__coin-core" />
              </span>
            </span>
          );
        })}

        <span className="option-node__surface" aria-hidden="true">
          <span className="option-node__art-half">
            <OptionArtwork
              imageUrl={option.image_url}
              code={option.code}
              name={displayName}
              className="option-node__art"
            />
            {isPending && !hasBet ? (
              <span className="option-node__my-bet option-node__my-bet--pending">
                Placing…
              </span>
            ) : hasBet ? (
              <span className="option-node__my-bet">
                You:<span className="game-gem">◆</span>
                {formatInteger(myBet)}
                {isPending ? " …" : ""}
              </span>
            ) : null}
          </span>

          <span className="option-node__payout-half">
            <span className="option-node__multiplier">{multiplier}</span>
          </span>
        </span>
      </button>

      <BettorAvatarScatter
        optionId={option.id}
        bettors={bettors}
        bounds={GREEDY_AVATAR_BOUNDS}
        containerClassName="option-node__bettors"
        avatarClassName="option-node__bettor-avatar"
        slotClassName="option-node__bettor-slot"
      />
    </div>
  );
}
