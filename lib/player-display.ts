import type { PlayerIdentity } from "@/types/greedy";

const BOT_LABEL_PREFIX = /^\[bot\]\s*/i;
const INTERNAL_BOT_ID_PREFIX = /^(?:gbot|demo-bot|bot)[-_]/i;

export function cleanDisplayName(displayName?: string | null): string {
  const trimmed = displayName?.trim() ?? "";
  if (!trimmed) return "";
  return trimmed.replace(BOT_LABEL_PREFIX, "").trim();
}

export function shortPlayerId(userId: string): string {
  const value = userId.trim();
  if (!value) return "Player";
  if (INTERNAL_BOT_ID_PREFIX.test(value)) {
    const cleaned = value
      .replace(/^(?:gbot|demo-bot|bot)[-_](?:greedy|classic|lucky|teen)?[-_]?/i, "")
      .replace(/[^a-zA-Z0-9]/g, "");
    const suffix = (cleaned || value.replace(/[^a-zA-Z0-9]/g, "")).slice(-4).toUpperCase();
    return suffix ? `Player ${suffix}` : "Player";
  }
  if (value.length <= 14) return value;
  return `${value.slice(0, 7)}…${value.slice(-4)}`;
}

export function playerDisplayName(player: Pick<PlayerIdentity, "user_id" | "display_name">): string {
  return cleanDisplayName(player.display_name) || shortPlayerId(player.user_id);
}
