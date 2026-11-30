"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, OctagonAlert, Settings2 } from "lucide-react";
import { BotPolicyCard } from "@/components/admin/bot-policy-and-risk";
import { SettingsForm } from "@/components/admin/house-profit/settings-form";
import { WinTargetList } from "@/components/admin/win-target";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { GAME_NAMES_BN } from "@/lib/house-profit-labels";
import { groupReminders, REMINDER_LEVELS, reminderText, SETTINGS_FORM_BN } from "@/lib/outcome-plan";
import { cn } from "@/lib/utils";
import type { OutcomePlanReminder, PlayableGameCode, SuggestedChange } from "@/types/admin";
import { SuggestedChangeList } from "./suggested-change";

const LOOK = {
  blocker: { icon: OctagonAlert, box: "border-loss/40 bg-loss-soft", tone: "text-loss" },
  warning: { icon: AlertTriangle, box: "border-coin/40 bg-coin-soft", tone: "text-coin" },
  handled: { icon: CheckCircle2, box: "border-ledger/30 bg-ledger-soft", tone: "text-ledger" },
  after: { icon: Clock, box: "border-line bg-paper", tone: "text-navy" },
} as const;

type Fix = {
  kind: NonNullable<OutcomePlanReminder["fix"]>;
  game: PlayableGameCode;
  title: string;
  level: OutcomePlanReminder["level"];
  changes: SuggestedChange[];
};

/** The forms a reminder needs, in order; older servers only name one. */
const formsFor = (fix: Fix): Array<SuggestedChange["target"]> => {
  const targets = (["house_profit", "bot_policy"] as const).filter((target) => fix.changes.some((change) => change.target === target));
  if (targets.length) return targets;
  return fix.kind === "win_targets" ? [] : [fix.kind];
};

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
                const changes = item.changes ?? [];
                return (
                  <li key={`${item.code}-${item.games.join()}`} className={cn("rounded-xl border p-3", box)}>
                    <p className="text-sm text-muted">{item.games.map((game) => GAME_NAMES_BN[game]).join(", ")}</p>
                    <p className="font-semibold text-navy">{text.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed">{text.detail}</p>
                    {changes.length > 0 && (
                      <div className="mt-2">
                        <p className="mb-1 text-sm font-semibold">
                          {level === "blocker" ? "যা বদলাতে হবে" : level === "after" ? "এমন না চাইলে যা বদলাবেন" : "সমাধান করতে চাইলে যা বদলাবেন"}
                          {changes.length > 1 && ` (${changes.length}টিই)`}
                        </p>
                        <SuggestedChangeList changes={changes} />
                      </div>
                    )}
                    {kind === "win_targets" && <p className="mt-2 text-sm">যে টার্গেট আর চান না, তালিকা থেকে সেটা বন্ধ করুন। রাখতে চাইলে কিছু করতে হবে না।</p>}
                    {kind && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {/* Each game has its own rules; win targets share one list. */}
                        {(kind === "win_targets" ? item.games.slice(0, 1) : item.games).map((game) => (
                          <button
                            key={game}
                            type="button"
                            onClick={() => setFix({ kind, game, level, title: text.title, changes })}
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
                  {fix.kind !== "win_targets" && `${GAME_NAMES_BN[fix.game]}: `}
                  {fix.title}
                </SheetTitle>
                <SheetDescription>
                  {fix.kind === "win_targets" ? "তালিকা থেকে টার্গেট বন্ধ করতে পারেন।" : "হাইলাইট করা ঘরে মান বসান, কারণ লিখে সেভ করুন।"} শেষ হলে এই প্যানেল বন্ধ করুন, রিমাইন্ডার নিজে থেকে আবার যাচাই হবে।
                </SheetDescription>
              </div>
              {fix.changes.length > 0 && (
                <p className="rounded-xl bg-coin-soft p-3 text-sm text-navy">
                  {fix.level === "after"
                    ? "প্ল্যান চলার সময় এই বদলের প্রভাব পড়বে না। প্ল্যান না চললে বা শেষ হলে কাজ করবে।"
                    : `শুধু ${GAME_NAMES_BN[fix.game]} গেমে বদলাবে, আর প্ল্যান শেষ হলেও থাকবে।`}
                  {fix.changes.some((change) => change.at_least) && " সীমা বাড়ালে কোম্পানির লসের ঝুঁকিও বাড়ে, তাই দরকারের বেশি বাড়াবেন না।"}
                </p>
              )}
              {formsFor(fix).map((target, index, all) => {
                const changes = fix.changes.filter((change) => change.target === target);
                return (
                  <section key={target} aria-label={SETTINGS_FORM_BN[target]} className="space-y-3">
                    <h3 className="text-base font-semibold text-navy">
                      {all.length > 1 && `ধাপ ${index + 1}/${all.length}: `}
                      {SETTINGS_FORM_BN[target]}
                      {all.length > 1 && <span className="block text-sm font-normal text-muted">এই ধাপ আলাদা করে সেভ করতে হবে।</span>}
                    </h3>
                    {target === "house_profit" ? <SettingsForm game={fix.game} changes={changes} /> : <BotPolicyCard fixedGame={fix.game} changes={changes} />}
                  </section>
                );
              })}
              {fix.kind === "win_targets" && <WinTargetList />}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
