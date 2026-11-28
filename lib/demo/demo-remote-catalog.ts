import type { ChipValue, GreedyConfig, PublicOption } from "@/types/greedy";
import type { DemoChip, DemoGreedyCatalog, DemoOption } from "@/lib/demo/demo-catalog";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1").replace(/\/$/, "");
const REMOTE_CATALOG_TIMEOUT_MS = 5_000;

type PublicConfigResponse = {
  game: { code: string; name: string; status: string };
  config: GreedyConfig & { options: PublicOption[]; chip_values: ChipValue[] };
};

/**
 * The public config hides probability weights, so the demo derives a weight
 * from the payout: weight ∝ denominator / numerator gives every option the
 * same expected return (matches the hand-tuned 840 / payout baseline).
 */
function demoWeight(option: PublicOption): number {
  const numerator = Number(option.payout_numerator);
  const denominator = Number(option.payout_denominator);
  if (!Number.isFinite(numerator) || numerator <= 0) return 1;
  if (!Number.isFinite(denominator) || denominator <= 0) return 1;
  return (840 * denominator) / numerator;
}

function toDemoOption(option: PublicOption): DemoOption {
  return {
    id: option.id,
    code: option.code,
    name: option.name,
    image_url: option.image_url,
    display_order: option.display_order,
    payout_numerator: String(option.payout_numerator),
    payout_denominator: String(option.payout_denominator),
    payout_multiplier:
      option.payout_multiplier ||
      `${Number(option.payout_numerator) / Number(option.payout_denominator)}x`,
    weight: demoWeight(option),
  };
}

function toDemoChip(chip: ChipValue): DemoChip {
  return {
    id: chip.id,
    amount: String(chip.amount),
    display_order: chip.display_order,
    is_enabled: chip.is_enabled !== false,
  };
}

/**
 * Build a demo catalog from the live, admin-published configuration so the
 * demo mirrors names, artwork, payouts, chips, timings and limits. Returns
 * null when the backend cannot be reached; callers keep the bundled catalog.
 */
export async function fetchRemoteDemoCatalog(
  path: "greedy-classic",
  fallback: DemoGreedyCatalog,
): Promise<DemoGreedyCatalog | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REMOTE_CATALOG_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/games/${path}/config`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: PublicConfigResponse };
    const config = body.data?.config;
    if (!config) return null;

    const options = [...config.options]
      .filter((option) => option.is_enabled !== false)
      .sort((left, right) => left.display_order - right.display_order)
      .map(toDemoOption);
    const chips = [...config.chip_values]
      .filter((chip) => chip.is_enabled !== false)
      .sort((left, right) => left.display_order - right.display_order)
      .map(toDemoChip);
    if (!options.length || !chips.length) return null;

    return {
      // Keep the bundled player-facing game name ("Monkey Wheel"); the DB name
      // is the internal "Greedy Classic".
      ...fallback,
      betting_duration_ms: config.betting_duration_ms,
      lock_duration_ms: config.lock_duration_ms,
      drawing_duration_ms: config.drawing_duration_ms,
      result_duration_ms: config.result_duration_ms,
      min_bet: String(config.min_bet),
      max_single_bet: String(config.max_single_bet),
      max_round_bet: String(config.max_round_bet),
      options,
      chips,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
