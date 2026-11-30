"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { AdminErrorAlert } from "@/components/admin/admin-ui";
import { Section, SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { NewPlanForm } from "./form";
import { ReminderList } from "./reminders";
import { PlanHistory, PlanStatus } from "./status";

/** লাভ/লস কন্ট্রোল: status, new plan, reminders and history in one place. */
export function OutcomePlanControl() {
  const canManage = hasAdminPermission(useAdminIdentity().role, "house_profit.manage");
  const queryClient = useQueryClient();
  const plans = useQuery({ queryKey: ["house-outcome-plans"], queryFn: adminClient.outcomePlans.list, refetchInterval: 10_000 });

  if (!plans.data) {
    return plans.isError ? <AdminErrorAlert error={plans.error} onRetry={() => void plans.refetch()} /> : <SkeletonBlock className="h-96 w-full" />;
  }
  const reminders = plans.data.games.flatMap((game) => game.reminders);

  return (
    <div className="space-y-6">
      {plans.isError && <AdminErrorAlert error={plans.error} onRetry={() => void plans.refetch()} compact />}
      <PlanStatus list={plans.data} canManage={canManage} />
      {reminders.length > 0 && (
        <Section title="চালু প্ল্যানের রিমাইন্ডার" description="সেটিংস বা হিসাব বদলালে এই তালিকাও বদলাবে।">
          <ReminderList reminders={reminders} onSettingsClosed={() => void queryClient.invalidateQueries({ queryKey: ["house-outcome-plans"] })} />
        </Section>
      )}
      {canManage ? <NewPlanForm /> : <p className="rounded-xl bg-paper p-3 text-sm">আপনার ভূমিকায় প্ল্যান শুধু দেখা যাবে। চালু বা বন্ধ করতে সুপার অ্যাডমিন বা গেম অপারেটরকে বলুন।</p>}
      <PlanHistory plans={plans.data.history} />
    </div>
  );
}
