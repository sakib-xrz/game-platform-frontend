"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminSelect } from "@/components/admin/admin-ui";
import { BotPolicyCard, PlayerRiskCard } from "@/components/admin/bot-policy-and-risk";
import { WinTargetList } from "@/components/admin/win-target";
import { ApprovalsAndHistory } from "@/components/admin/house-profit/approvals-history";
import { OutcomePlanControl } from "@/components/admin/house-profit/outcome-plan/control";
import { SettingsForm } from "@/components/admin/house-profit/settings-form";
import { HouseProfitSummary } from "@/components/admin/house-profit/summary";
import { PageHeader, UrlTabs } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { GAME_CODES, GAME_NAMES_BN } from "@/lib/house-profit-labels";
import type { HouseProfitGameCode } from "@/types/admin";

/** লাভ-লস নিয়ন্ত্রণ: summary, rules, bots & players, history — one tab each. */
export function HouseProfitAdminPanel() {
  const [game, setGame] = useState<HouseProfitGameCode>("default");
  const approvals = useQuery({
    queryKey: ["house-profit-approvals"],
    queryFn: () => adminClient.approvalsPaged("?page=1&limit=100"),
    refetchInterval: 15_000,
    enabled: hasAdminPermission(useAdminIdentity().role, "approval.read"),
    select: (result) => result.data.filter((item) => item.action_type === "house_profit.update" && ["pending", "approved"].includes(item.status)).length,
  });

  const gamePicker = (
    <div className="mb-5 max-w-sm">
      <p className="mb-1 text-sm text-muted">কোন গেমের নিয়ম</p>
      <AdminSelect label="কোন গেমের নিয়ম" value={game} onValueChange={(value) => setGame(value as HouseProfitGameCode)} options={GAME_CODES.map((code) => ({ value: code, label: GAME_NAMES_BN[code] }))} />
      <p className="mt-1 text-sm text-muted">“সব গেমের ডিফল্ট” বদলালে যেসব গেমের নিজস্ব নিয়ম নেই, সবগুলোতে খাটবে।</p>
    </div>
  );

  return (
    <div>
      <PageHeader title="লাভ-লস নিয়ন্ত্রণ" description="কোম্পানি কত রাখবে, প্লেয়ার কত ফেরত পাবে আর কখন লস আটকাতে হবে — এখান থেকে ঠিক করুন।" />
      <UrlTabs
        tabs={[
          { value: "control", label: "লাভ/লস কন্ট্রোল", content: <OutcomePlanControl /> },
          { value: "summary", label: "সারাংশ", content: <HouseProfitSummary /> },
          { value: "rules", label: "নিয়ম সেটিং", content: <>{gamePicker}<SettingsForm game={game} /></> },
          {
            value: "bots",
            label: "বট ও প্লেয়ার",
            content: (
              <div className="space-y-6">
                <WinTargetList />
                <BotPolicyCard />
                <PlayerRiskCard />
              </div>
            ),
          },
          { value: "history", label: "ইতিহাস ও অনুমোদন", badge: approvals.data ?? null, content: <>{gamePicker}<ApprovalsAndHistory game={game} /></> },
        ]}
      />
    </div>
  );
}
