"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AdminSelect } from "@/components/admin/admin-ui";
import { useAdminIdentity } from "@/components/admin/admin-gate";
import { Section, SkeletonBlock } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";
import { formatCoins, formatRelative } from "@/lib/admin-format";
import { permissionsFor } from "@/lib/admin-permissions";
import { MODE_LABELS_BN } from "@/lib/house-profit-labels";
import type { AdminRuntime, SteeringMode } from "@/types/admin";
import type { GameDescriptor } from "./descriptors";
import { TimingSummary, MeasuredTiming } from "./round-timing";

const AVAILABILITY = [
  { value: "active", label: "চালু — প্লেয়াররা খেলতে পারবে" },
  { value: "paused", label: "বিরতি — নতুন রাউন্ড শুরু হবে না" },
  { value: "maintenance", label: "মেইনটেন্যান্স — প্লেয়াররা রক্ষণাবেক্ষণের বার্তা দেখবে" },
  { value: "disabled", label: "বন্ধ — গেম পুরোপুরি বন্ধ (রাউন্ড না চললে)" },
] as const;

export function SummaryTab({ game, runtime }: { game: GameDescriptor; runtime: AdminRuntime }) {
  const can = permissionsFor(useAdminIdentity().role);
  const queryClient = useQueryClient();
  const [availability, setAvailability] = useState<(typeof AVAILABILITY)[number]["value"]>("active");
  const live = useQuery({
    queryKey: ["house-profit-live"],
    queryFn: adminClient.houseProfit.live,
    refetchInterval: 5_000,
    enabled: can["game.read"],
    select: (data) => data.games.find((row) => row.game_code === game.profitCode),
  });
  const setStatus = useMutation({
    mutationFn: () => adminClient.gameOps(game.slug).setAvailability(availability),
    onSuccess: async () => {
      toast.success("গেমের অবস্থা বদলানো হয়েছে");
      await queryClient.invalidateQueries({ queryKey: ["admin", game.slug] });
    },
    onError: (error) => notifyAdminError(error, "অবস্থা বদলানো যায়নি"),
  });

  const config = runtime.active_config_version;
  const mode = live.data?.last?.mode as SteeringMode | null | undefined;
  const modeInfo = mode ? MODE_LABELS_BN[mode] : null;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="চালু সেটিং এক নজরে" description={runtime.current_round && runtime.current_round.config_version_id !== config?.id ? "নতুন সেটিং পরের রাউন্ড থেকে কার্যকর হবে।" : "প্লেয়াররা এখন যে নিয়মে খেলছে।"}>
        {config ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <TimingSummary config={config} />
            {can["round.read"] && <MeasuredTiming slug={game.slug} configId={config.id} />}
            <div><dt className="text-muted">এক বেটে</dt><dd className="font-semibold">{formatCoins(config.min_bet)} – {formatCoins(config.max_single_bet)} কয়েন</dd></div>
            <div><dt className="text-muted">এক রাউন্ডে সর্বোচ্চ</dt><dd className="font-semibold">{formatCoins(config.max_round_bet)} কয়েন</dd></div>
            <div className="col-span-2 rounded-xl bg-paper p-3">
              <dt className="text-muted">হিসাব</dt>
              <dd className="mt-0.5">{game.mathSummary(config)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted">এখনো কোনো সেটিং পাবলিশ হয়নি। “সেটিং” ট্যাব থেকে একটি পাবলিশ করুন, তারপর গেম চালু করুন।</p>
        )}
      </Section>

      <Section title="লাভ নিয়ন্ত্রণ এখন কী করছে" description="এই গেমের শেষ রাউন্ডে নেওয়া সিদ্ধান্ত।">
        {live.isLoading ? (
          <SkeletonBlock className="h-20 w-full" />
        ) : modeInfo ? (
          <div>
            <p className="text-lg font-semibold">{modeInfo.label}</p>
            <p className="mt-1 leading-relaxed text-muted">{modeInfo.meaning}</p>
            <p className="mt-2 text-sm text-muted">{formatRelative(live.data?.last?.decided_at)}</p>
          </div>
        ) : (
          <p className="text-muted">আজ এখনো কোনো রাউন্ডে আসল প্লেয়ার খেলেনি।</p>
        )}
      </Section>

      {can["game.runtime.control"] && (
        <Section title="প্লেয়ারদের জন্য গেমের অবস্থা" description="গেম লবিতে প্লেয়াররা কী দেখবে তা ঠিক করুন।" className="lg:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="sm:w-96">
              <AdminSelect label="গেমের অবস্থা" value={availability} onValueChange={(value) => setAvailability(value as typeof availability)} options={AVAILABILITY.map((item) => ({ value: item.value, label: item.label }))} />
            </div>
            <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate()} className="h-10 rounded-xl bg-navy px-4 font-medium text-white disabled:opacity-40">
              অবস্থা সেট করুন
            </button>
          </div>
        </Section>
      )}
    </div>
  );
}
