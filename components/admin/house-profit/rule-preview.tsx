"use client";

import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { explainProfitRules } from "@/lib/admin-explain";
import { formatCoins, formatCoinsShort } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { HouseProfitSettings } from "@/types/admin";

function Row({ label, before, after, children }: { label: string; before?: string; after: string; children?: ReactNode }) {
  const changed = before !== undefined && before !== after;
  return (
    <li className={cn("rounded-xl px-3 py-2.5", changed ? "bg-coin-soft" : "bg-paper")}>
      <div className="text-sm text-muted">{label}</div>
      <div className="flex flex-wrap items-center gap-2 font-semibold text-navy">
        {changed && (
          <>
            <span className="font-normal text-muted line-through decoration-muted/60">{before}</span>
            <ArrowRight className="size-4 text-coin" aria-label="থেকে বদলে" />
          </>
        )}
        <span>{after}</span>
      </div>
      {children && <div className="mt-0.5 text-sm leading-relaxed text-muted">{children}</div>}
    </li>
  );
}

/**
 * "এই সেটিং দিলে কী হবে" — turns the settings into concrete outcomes in coins,
 * and shows what changes compared with the live settings.
 */
export function RulePreview({ current, draft }: { current: HouseProfitSettings; draft: HouseProfitSettings }) {
  const now = explainProfitRules(current);
  const next = explainProfitRules(draft);
  const pct = (value: number) => `${Number(value.toFixed(1))}`;

  return (
    <aside aria-label="এই সেটিং দিলে কী হবে" className="rounded-2xl border border-line bg-white p-4">
      <h3 className="text-base font-semibold">এই সেটিং দিলে কী হবে</h3>
      <p className="mt-0.5 text-sm text-muted">হলুদ ঘর মানে আপনার পরিবর্তনে ফলাফল বদলাচ্ছে।</p>

      <div className="mt-4 rounded-xl border border-line p-3">
        <p className="text-sm text-muted">প্রতি 100 কয়েন বেটে, গড়ে</p>
        <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-paper" aria-hidden="true">
          <div className="bg-ledger" style={{ width: `${Math.max(0, Math.min(100, next.per100.company))}%` }} />
          <div className="bg-coin" style={{ width: `${Math.max(0, Math.min(100, next.per100.players))}%` }} />
        </div>
        <div className="mt-2 flex justify-between gap-2 text-sm">
          <span><span className="font-semibold text-ledger">{pct(next.per100.company)} কয়েন</span> কোম্পানি রাখবে</span>
          <span><span className="font-semibold text-coin">{pct(next.per100.players)} কয়েন</span> প্লেয়াররা ফেরত পাবে</span>
        </div>
      </div>

      <ul className="mt-3 space-y-2">
        <Row
          label="এক রাউন্ডে প্লেয়াররা মিলে সর্বোচ্চ জিততে পারবে"
          before={formatCoinsShort(now.roundCap)}
          after={next.roundCap > 0n ? formatCoinsShort(next.roundCap) : "কোনো সীমা নেই"}
        >
          দৈনিক লস সীমার {pct(draft.round_payout_cap_pct_of_daily_loss)}%, বড় জয়ের মোড অনুযায়ী সমন্বয় করে।{draft.outcome_mode !== "fair" && " বট পলিসির সীমা এর চেয়ে কম হলে সেটাই খাটবে।"}
        </Row>
        <Row
          label={draft.outcome_mode === "fair" ? "এক দিনে কোম্পানির সর্বোচ্চ লস" : "এক দিনে এত লস হলে জরুরি ব্রেক"}
          before={`${formatCoins(now.dailyLossLimit)} কয়েন`}
          after={`${formatCoins(next.dailyLossLimit)} কয়েন`}
        >
          {draft.outcome_mode === "fair"
            ? "এই গেমে আজকের লস এর বেশি হবে এমন ফল আসবে না। সীমার কাছে গেলে শুধু বড় জয় বন্ধ হয়, ছোট জয় চলতে থাকে; আজ লাভ হলে সীমার জায়গাও ততটা বাড়ে। হিসাব নতুন করে শুরু হয় বাংলাদেশ সময় রাত 12টায়।"
            : "সেদিন বাকি সময় কোনো প্লেয়ার জিতবে না; পরের দিন (বাংলাদেশ সময় রাত 12টা) থেকে স্বাভাবিক।"}
        </Row>
        {draft.outcome_mode !== "fair" && (<>
        <Row
          label="স্বাভাবিক সময়ে প্লেয়ারকে ফেরত থাকবে"
          before={`${pct(now.rtpRange.floor)}% – ${pct(now.rtpRange.ceiling)}%`}
          after={`${pct(next.rtpRange.floor)}% – ${pct(next.rtpRange.ceiling)}%`}
        >
          লাভ লক্ষ্যের বেশি হলে ফেরত বাড়ে, কম হলে কমে — কিন্তু এই সীমার বাইরে যায় না।
        </Row>
        <Row
          label="হারছে এমন প্লেয়ারকে বাড়তি সুযোগ"
          before={`+${pct(now.giveBack.boostPct)}% (সর্বোচ্চ ${pct(now.giveBack.ceiling)}%)`}
          after={`+${pct(next.giveBack.boostPct)}% (সর্বোচ্চ ${pct(next.giveBack.ceiling)}%)`}
        >
          শেষ {next.giveBack.windowDays} দিনে বা আজীবন লসে থাকা প্লেয়ারদের জন্য।
        </Row>
        <Row
          label="সাপ্তাহিক গ্যারান্টি"
          before={now.weekly.enabled ? `চালু, কমপক্ষে ${pct(now.weekly.minProfitPct)}%` : "বন্ধ"}
          after={next.weekly.enabled ? `চালু, কমপক্ষে ${pct(next.weekly.minProfitPct)}%` : "বন্ধ"}
        >
          {next.weekly.enabled
            ? `গত 7 দিনে ${formatCoinsShort(next.weekly.startsAfter)} কয়েনের বেশি বেট হলে কাজ শুরু করে; তখন এক রাউন্ডে প্লেয়ারদের ফেরত ওই রাউন্ডের বেটের ${pct(next.weekly.recoveryCapPctOfStake)}%-এর মধ্যে রাখা হয়।`
            : "সাপ্তাহিক লাভ কমে গেলেও আলাদা কোনো ব্যবস্থা নেওয়া হবে না।"}
        </Row>
        </>)}
      </ul>
    </aside>
  );
}
