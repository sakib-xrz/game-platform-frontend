"use client";

import { useMemo, useRef } from "react";
import { Users, X } from "lucide-react";
import { PlayerAvatar } from "@/components/greedy/player-avatar";
import { getPlayerProfile } from "@/lib/player-identity";
import {
  roundParticipants,
  type Participant,
  type PlayerOwnBet,
} from "@/lib/round-participants";
import styles from "./round-participants.module.css";

export function RoundParticipants({
  roundId,
  bettors,
  myBets,
  className,
  countClassName,
  currentUserId,
  currentUserName,
}: {
  roundId?: string | null;
  bettors?: readonly Participant[];
  myBets?: readonly PlayerOwnBet[];
  className: string;
  countClassName: string;
  currentUserId?: string | null;
  currentUserName?: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const resolvedCurrentName = useMemo(() => {
    if (currentUserName?.trim()) return currentUserName;
    if (!currentUserId) return null;
    const profile = getPlayerProfile();
    return profile?.userId === currentUserId ? (profile.displayName ?? null) : null;
  }, [currentUserId, currentUserName]);

  const { count, players } = useMemo(
    () =>
      roundParticipants(bettors ?? [], {
        roundId,
        currentUserId,
        currentUserName: resolvedCurrentName,
        myBets,
      }),
    [bettors, currentUserId, myBets, resolvedCurrentName, roundId],
  );

  // Single source of truth: toolbar badge, dialog header, and rendered rows all use `count === players.length`.
  const summary = `${count} player${count === 1 ? "" : "s"}`;

  return (
    <>
      <button
        type="button"
        className={`${className} ${styles.trigger}`}
        title={`${summary} in this round`}
        aria-label={`${summary} in this round. Show players`}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Users aria-hidden="true" />
        <strong className={countClassName}>{count}</strong>
      </button>
      <dialog
        ref={dialog}
        aria-label="Players in this round"
        className={styles.panel}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.body}>
          <div className={styles.header}>
            <div>
              <h2>This round</h2>
              <p>{summary}</p>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {players.length > 0 ? (
            <ul>
              {players.map((player, index) => (
                <li key={player.id}>
                  <PlayerAvatar
                    player={{ user_id: player.name, display_name: player.name, avatar_url: null }}
                    className={styles.avatar}
                    amount={player.totalAmount}
                    fallbackIndex={index}
                  />
                  <span className={styles.name}>
                    {player.name}
                    {player.isCurrentUser ? <em> (You)</em> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No players have placed a bet in this round yet.</p>
          )}
        </div>
      </dialog>
    </>
  );
}
