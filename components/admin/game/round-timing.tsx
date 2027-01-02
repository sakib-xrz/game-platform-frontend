"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminClient } from "@/lib/admin-client";
import { defaultTiming, roundAverages, timingFields, type RoundTiming } from "@/lib/round-timing";
import type { GameSlug } from "@/types/admin";
import { seconds } from "./shared";

export function TimingFields({ initial, onChange, readOnly, minResult = 1 }: {
  initial: RoundTiming;
  onChange: (key: keyof RoundTiming, ms: number) => void;
  readOnly: boolean;
  minResult?: number;
}) {
  const [preset, setPreset] = useState(0);
  return <>
    {timingFields.map(({ name, label, min, max }) => (
      <div key={name} className="space-y-2">
        <Label htmlFor={name}>{label} (সেকেন্ড)</Label>
        <Input key={preset} id={name} name={name} type="number" inputMode="decimal" required
          disabled={readOnly} min={name === "result_duration_ms" ? minResult : min} max={max} step="0.001"
          defaultValue={(preset ? defaultTiming : initial)[name] / 1000}
          onChange={(e) => {
            if (e.target.validity.valid) onChange(name, Math.round(e.target.valueAsNumber * 1000));
          }} />
      </div>
    ))}
    {!readOnly && <button type="button" className="col-span-full justify-self-start rounded-lg border px-3 py-2 text-sm font-medium"
      onClick={() => {
        timingFields.forEach(({ name }) => onChange(name, defaultTiming[name]));
        setPreset((n) => n + 1);
      }}>৩০ / ১ / ১০ / ৫ সেকেন্ড বসান</button>}
  </>;
}

export function TimingSummary({ config }: { config: RoundTiming }) {
  return <>{timingFields.map(({ name, label }) => (
    <div key={name}><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{seconds(config[name])}</dd></div>
  ))}</>;
}

export function MeasuredTiming({ slug, configId }: { slug: GameSlug; configId: string }) {
  const rounds = useQuery({
    queryKey: ["game-ops", slug, "round-timing", configId],
    queryFn: () => adminClient.gameOps(slug).rounds("?page=1&limit=11"),
    refetchInterval: 30_000,
  });
  const stats = roundAverages(rounds.data?.data ?? [], configId);
  return <div className="col-span-full rounded-xl bg-paper p-3">
    <dt className="text-muted">চালু সেটিংয়ে গড় সময়{stats && ` · সর্বশেষ ${stats.count} রাউন্ড`}</dt>
    <dd className="mt-1 tabular-nums">{rounds.isError ? "রাউন্ডের তথ্য পাওয়া যায়নি" :
      rounds.isPending ? "হিসাব হচ্ছে…" : stats ?
        <>রাউন্ড শেষ থেকে নতুন বেট শুরু <strong>{seconds(stats.gap)}</strong><br />
        এক বেট শুরু থেকে পরের বেট শুরু <strong>{seconds(stats.cycle)}</strong></> :
        "পরপর দুটি রাউন্ড শুরু হলে গড় দেখা যাবে।"}</dd>
  </div>;
}
