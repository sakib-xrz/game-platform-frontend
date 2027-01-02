'use client';

import { useMemo, useRef } from "react";
import { Bot, Users, X } from "lucide-react";
import { roundParticipants, type Participant } from "@/lib/round-participants";
import styles from "./round-participants.module.css";

export function RoundParticipants({ bettors, className, countClassName }: {
  bettors?: readonly Participant[];
  className: string;
  countClassName: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { humanCount, bots } = useMemo(() => roundParticipants(bettors ?? []), [bettors]);
  const summary = `${humanCount} human player${humanCount === 1 ? "" : "s"} · ${bots.length} bot${bots.length === 1 ? "" : "s"}`;
  return (
    <>
      <button
        type="button"
        className={`${className} ${styles.trigger}`}
        title={summary}
        aria-label={`This round, ${summary}. Show participants`}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Users aria-hidden="true" />
        <strong className={countClassName}>{humanCount}</strong>
        {bots.length > 0 && <span className={styles.tag}>BOT ×{bots.length}</span>}
      </button>
      <dialog
        ref={dialog}
        aria-label="Round participants"
        className={styles.panel}
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.body}>
          <div className={styles.header}>
            <div><h2>This round</h2><p>{summary}</p></div>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} /></button>
          </div>
          {bots.length > 0 && (
            <>
              <p className={styles.note}>Bots are automated players. Names are aliases.</p>
              <ul>
                {bots.map(name => (
                  <li key={name}><span><Bot size={15} aria-hidden="true" /> BOT</span>{name}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
