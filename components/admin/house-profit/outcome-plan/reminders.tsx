"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, OctagonAlert, Settings2 } from "lucide-react";
import { BotPolicyCard } from "@/components/admin/bot-policy-and-risk";
import { SettingsForm } from "@/components/admin/house-profit/settings-form";
import { WinTargetList } from "@/components/admin/win-target";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { groupReminders, REMINDER_LEVELS, reminderText } from "@/lib/outcome-plan";
import { cn } from "@/lib/utils";
import type { OutcomePlanReminder, PlayableGameCode } from "@/types/admin";

const LOOK = {
  blocker: { icon: OctagonAlert, box: "border-loss/40 bg-loss-soft", tone: "text-loss" },
  warning: { icon: AlertTriangle, box: "border-coin/40 bg-coin-soft", tone: "text-coin" },
  handled: { icon: CheckCircle2, box: "border-ledger/30 bg-ledger-soft", tone: "text-ledger" },
  after: { icon: Clock, box: "border-line bg-paper", tone: "text-navy" },
} as const;

const FIX_TITLE = { house_profit: "লাভ-লসের নিয়ম", bot_policy: "বট পলিসি", win_targets: "প্লেয়ার উইন-টার্গেট" } as const;

type Fix = { kind: NonNullable<OutcomePlanReminder["fix"]>; game: PlayableGameCode };

/** Every reminder in one list; settings open in a drawer on this same page. */
export function ReminderList({ reminders, onSettingsClosed }: { reminders: OutcomePlanReminder[]; onSettingsClosed: () => void }) {
  const [fix, setFix] = useState<Fix | null>(null);
  const groups = groupReminders(reminders);

  return (
    <div className="space-y-5">
      {REMINDER_LEVELS.map(({ level, title, hint }) => {
        const items = groups.filter((item) => item.level === level);
        if (!items.length) return null;
        const { icon: Icon, box, tone } = LOOK[level];
        return (
          <section key={level} aria-label={title}>
            <h3 className={cn("flex items-center gap-2 font-semibold", tone)}>
              <Icon className="size-5 shrink-0" aria-hidden="true" /> {title} ({items.length})
            </h3>
            <p className="mt-0.5 text-sm text-muted">{hint}</p>
            <ul className="mt-2 grid gap-2 lg:grid-cols-2">
              {items.map((item) => {
                const text = reminderText(item);
                const kind = item.fix;
                return (
                  <li key={`${item.code}-${item.games.join()}`} className={cn("rounded-xl border p-3", box)}>
                    <p className="text-sm text-muted">{item.games.map((game) => GAME_NAMES_BN[game]).join(", ")}</p>
                    <p className="font-semibold text-navy">{text.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed">{text.detail}</p>
                    {kind && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {/* Each game has its own rules; win targets share one list. */}
                        {(kind === "win_targets" ? item.games.slice(0, 1) : item.games).map((game) => (
                          <button
                            key={game}
                            type="button"
                            onClick={() => setFix({ kind, game })}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium"
                          >
                            <Settings2 className="size-4" aria-hidden="true" />
                            {kind === "win_targets" ? "উইন-টার্গেট দেখুন" : `${GAME_NAMES_BN[game]}: সেটিংস খুলুন`}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <Sheet
        open={fix !== null}
        onOpenChange={(open) => {
          if (open) return;
          setFix(null);
          onSettingsClosed();
        }}
      >
        <SheetContent className="admin-console w-full overflow-y-auto p-4 sm:max-w-5xl sm:p-6">
          {fix && (
            <>
              <div className="pr-8">
                <SheetTitle className="text-lg">
                  {FIX_TITLE[fix.kind]}
                  {fix.kind !== "win_targets" && ` · ${GAME_NAMES_BN[fix.game]}`}
                </SheetTitle>
                <SheetDescription>সেভ করে এই প্যানেল বন্ধ করুন। রিমাইন্ডার নিজে থেকে আবার যাচাই হবে।</SheetDescription>
              </div>
              {fix.kind === "house_profit" && <SettingsForm game={fix.game} />}
              {fix.kind === "bot_policy" && <BotPolicyCard initialGame={fix.game} />}
              {fix.kind === "win_targets" && <WinTargetList />}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
