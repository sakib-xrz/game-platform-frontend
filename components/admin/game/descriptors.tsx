"use client";

import type { ReactNode } from "react";
import { ConfigEditor } from "@/components/admin/config-editor";
import { TeenPattiConfigEditor } from "@/components/admin/teen-patti-config-editor";
import { adminClient } from "@/lib/admin-client";
import { optionMath, teenPattiMath } from "@/lib/admin-explain";
import { classicFallbackArtwork } from "@/lib/greedy-classic-art";
import type {
  AdminConfigVersion,
  AdminRuntime,
  CreateAdminConfigInput,
  CreateTeenPattiAdminConfigInput,
  GameSlug,
  TeenPattiAdminConfigVersion,
} from "@/types/admin";

/** Fields every game's config version shares. */
export type AnyConfig = AdminConfigVersion | TeenPattiAdminConfigVersion;

export type EditorProps = { config?: AnyConfig; readOnly: boolean; submitLabel: string; onSave: (payload: unknown) => Promise<void> };

/** Everything that differs between the four games; the console handles the rest. */
export type GameDescriptor = {
  slug: GameSlug;
  name: string;
  /** Code used by the house-profit overview. */
  profitCode: "greedy" | "greedy-classic" | "lucky-77" | "teen-patti";
  approvalPrefix: string;
  client: {
    runtime: () => Promise<AdminRuntime>;
    configs: () => Promise<AnyConfig[]>;
    resume: () => Promise<unknown>;
    pause: () => Promise<unknown>;
    publish: (id: string) => Promise<unknown>;
    publishApproved: (approvalId: string) => Promise<unknown>;
    createConfig: (payload: never) => Promise<AnyConfig>;
    updateConfig: (id: string, payload: never) => Promise<unknown>;
    cloneConfig?: (id: string) => Promise<{ id: string }>;
  };
  /** Words for what players pick: অপশন or ডেক. */
  optionWord: string;
  editor: (props: EditorProps) => ReactNode;
  /** One-line plain description of the game's math for this config. */
  mathSummary: (config: AnyConfig) => string;
};

const weightedInput = (config: AdminConfigVersion): CreateAdminConfigInput => ({
  betting_duration_ms: config.betting_duration_ms,
  lock_duration_ms: config.lock_duration_ms,
  drawing_duration_ms: config.drawing_duration_ms,
  result_duration_ms: config.result_duration_ms,
  min_bet: config.min_bet,
  max_single_bet: config.max_single_bet,
  max_round_bet: config.max_round_bet,
  notes: config.notes || "",
  options: config.options.map(({ code, name, image_url, asset_id, display_order, payout_numerator, payout_denominator, probability_weight, is_enabled }) => ({
    code, name, image_url, asset_id, display_order, payout_numerator, payout_denominator, probability_weight, is_enabled,
  })),
  chip_values: config.chip_values.map(({ amount, display_order, is_enabled }) => ({ amount, display_order, is_enabled })),
});

const teenPattiInput = (config: TeenPattiAdminConfigVersion): CreateTeenPattiAdminConfigInput => ({
  betting_duration_ms: config.betting_duration_ms,
  lock_duration_ms: config.lock_duration_ms,
  drawing_duration_ms: config.drawing_duration_ms,
  result_duration_ms: config.result_duration_ms,
  min_bet: config.min_bet,
  max_single_bet: config.max_single_bet,
  max_round_bet: config.max_round_bet,
  rake_bps: config.rake_bps,
  winner_payout_bps: config.winner_payout_bps ?? 20000,
  notes: config.notes || "",
  options: config.options.map(({ code, name, image_url, asset_id, display_order, is_enabled }) => ({ code, name, image_url, asset_id, display_order, is_enabled })),
  chip_values: config.chip_values.map(({ amount, display_order, is_enabled }) => ({ amount, display_order, is_enabled })),
});

const weightedSummary = (config: AnyConfig) => {
  const math = optionMath((config as AdminConfigVersion).options);
  const worst = math.options.reduce((top, option) => (option.returnPer100 > (top?.returnPer100 ?? -1) ? option : top), math.options[0]);
  return worst
    ? `${math.options.length}টি অপশন · সবচেয়ে বেশি ফেরতের অপশন ${worst.code}: প্রতি 100 বেটে ~${worst.returnPer100.toFixed(0)} ফেরত (লাভ নিয়ন্ত্রণের আগে)`
    : "কোনো চালু অপশন নেই";
};

const weightedEditor = (gameLabel: string, client: typeof adminClient.greedyClassic | typeof adminClient.lucky77 | null, extra: { lockOptionCodes?: boolean; fallbackArtwork?: typeof classicFallbackArtwork } = {}) =>
  function WeightedEditor({ config, readOnly, submitLabel, onSave }: EditorProps) {
    return (
      <ConfigEditor
        key={config?.id ?? "new"}
        initial={weightedInput(config as AdminConfigVersion)}
        submitLabel={submitLabel}
        readOnly={readOnly}
        onSave={onSave as (payload: CreateAdminConfigInput) => Promise<void>}
        gameLabel={gameLabel}
        {...(client ? { validateConfig: client.validateConfig, uploadAsset: client.uploadAsset } : {})}
        {...extra}
      />
    );
  };

export const GAME_DESCRIPTORS: Record<GameSlug, GameDescriptor> = {
  greedy: {
    slug: "greedy",
    name: "গ্রিডি",
    profitCode: "greedy",
    approvalPrefix: "greedy",
    client: adminClient as unknown as GameDescriptor["client"],
    optionWord: "অপশন",
    editor: weightedEditor("গ্রিডি", null),
    mathSummary: weightedSummary,
  },
  "greedy-classic": {
    slug: "greedy-classic",
    name: "মাঙ্কি হুইল",
    profitCode: "greedy-classic",
    approvalPrefix: "greedy_classic",
    client: adminClient.greedyClassic as unknown as GameDescriptor["client"],
    optionWord: "অপশন",
    editor: weightedEditor("মাঙ্কি হুইল", adminClient.greedyClassic, { fallbackArtwork: classicFallbackArtwork }),
    mathSummary: weightedSummary,
  },
  "lucky-77": {
    slug: "lucky-77",
    name: "লাকি 77",
    profitCode: "lucky-77",
    approvalPrefix: "lucky_77",
    client: adminClient.lucky77 as unknown as GameDescriptor["client"],
    optionWord: "অপশন",
    editor: weightedEditor("লাকি 77", adminClient.lucky77, { lockOptionCodes: true }),
    mathSummary: weightedSummary,
  },
  "teen-patti": {
    slug: "teen-patti",
    name: "তিন পাত্তি",
    profitCode: "teen-patti",
    approvalPrefix: "teen_patti",
    client: adminClient.teenPatti as unknown as GameDescriptor["client"],
    optionWord: "ডেক",
    editor: function TeenPattiEditor({ config, readOnly, submitLabel, onSave }: EditorProps) {
      return (
        <TeenPattiConfigEditor
          key={config?.id ?? "new"}
          initial={teenPattiInput(config as TeenPattiAdminConfigVersion)}
          submitLabel={submitLabel}
          readOnly={readOnly}
          onSave={onSave as (payload: CreateTeenPattiAdminConfigInput) => Promise<void>}
        />
      );
    },
    mathSummary: (config) => {
      const tp = config as TeenPattiAdminConfigVersion;
      const math = teenPattiMath(tp.winner_payout_bps ?? 20000, tp.rake_bps);
      return `3টি ডেক · জয়ী পায় ${math.multiplier.toFixed(2)}x · প্রতিটি ডেক জেতার সম্ভাবনা ~33% · প্রতি 100 বেটে ~${math.returnPer100.toFixed(0)} ফেরত (লাভ নিয়ন্ত্রণের আগে)`;
    },
  },
};
