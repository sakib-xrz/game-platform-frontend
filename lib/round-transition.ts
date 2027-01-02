import type { GreedySnapshot, RoundOpenedEvent as WheelOpen } from "@/types/greedy";
import type { TeenPattiSnapshot, RoundOpenedEvent as TableOpen } from "@/types/teen-patti";

/** Count normal delivery latency as part of showing a fresh card, but never
 * restart a full timer on reconnect or for a delayed result. A new round
 * always dismisses the previous card, even if this timer has not fired. */
export function resultDisplayMs(duration: number, age: number, watched: boolean) {
  if (!Number.isFinite(age) || !Number.isFinite(duration)) return 0;
  const remaining = Math.min(30_000, duration) - Math.max(0, age);
  if (remaining < 800) return 0;
  return watched && age < Math.min(duration / 4, 750) ? Math.min(30_000, duration) : remaining;
}

// A snapshot timestamp was sampled before the response crossed the network.
// Don't rewind the live clock when a slow response finally arrives.
export function snapshotOffset(serverTime: string, receivedAt: number, previous: number | null, requestMs: number) {
  const sample = Date.parse(serverTime) - receivedAt;
  if (previous !== null && sample < previous && previous - sample <= requestMs) return previous;
  return sample;
}

function opening(current: GreedySnapshot | TeenPattiSnapshot, event: WheelOpen | TableOpen, now: number) {
  const start = Date.parse(event.betting_started_at);
  const end = Date.parse(event.betting_ends_at);
  const config = current.active_config;
  // Events carry the real server window, options and chips. If an admin just
  // published a different config, fetch its limits before allowing any bets.
  if (!event.round_id || !/^\d+$/.test(event.round_number) ||
      (current.round && (current.round.id === event.round_id ||
        BigInt(current.round.round_number) >= BigInt(event.round_number))) ||
      current.game.status !== "active" || current.runtime.status !== "running" ||
      !(start < end && end > now) || end - start !== config.betting_duration_ms ||
      !event.options?.length || !event.chip_values?.length ||
      !event.options.every(o => config.options.some(c => c.id === o.id)) ||
      !event.chip_values.every(o => config.chip_values.some(c => c.id === o.id))) return null;

  return {
    id: event.round_id,
    round_number: event.round_number,
    config_version_id: config.id,
    status: "betting_open",
    betting_started_at: event.betting_started_at,
    betting_ends_at: event.betting_ends_at,
    betting_duration_ms: end - start,
    lock_duration_ms: config.lock_duration_ms,
    drawing_duration_ms: config.drawing_duration_ms,
    result_duration_ms: config.result_duration_ms,
    min_bet: config.min_bet,
    max_single_bet: config.max_single_bet,
    max_round_bet: config.max_round_bet,
    chip_values: event.chip_values,
    drawing_started_at: null,
    result_reveal_at: null,
    bettors: [],
    result: null,
  };
}

export function openWheel(current: GreedySnapshot, event: WheelOpen, now: number): GreedySnapshot | null {
  const base = opening(current, event, now);
  if (!base) return null;
  return { ...current, my_bets: [], round: {
    ...base, phase_seq: event.phase_seq, daily_round_number: event.daily_round_number,
    options: event.options.map(option => ({
      ...current.active_config.options.find(item => item.id === option.id), ...option,
    })),
  } };
}

export function openTable(current: TeenPattiSnapshot, event: TableOpen, now: number): TeenPattiSnapshot | null {
  const base = opening(current, event, now);
  if (!base || !event.preview_cards?.length) return null;
  return { ...current, my_bets: [], round: {
    ...base, options: event.options, preview_cards: event.preview_cards,
    result_commitment: event.result_commitment, rake_bps: event.rake_bps,
    player_count: 0, round_bet_count: 0, option_pot_totals: [],
  } };
}
