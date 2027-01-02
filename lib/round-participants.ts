export type Participant = { user_id: string; display_name?: string | null };

export function roundParticipants(bets: readonly Participant[]) {
  const participants = new Map<string, string>();
  for (const { user_id, display_name } of bets) {
    if (!participants.has(user_id) || display_name) {
      participants.set(user_id, display_name?.trim() || "");
    }
  }
  const bots: string[] = [];
  for (const [id, name] of participants) {
    // Recognize pre-deployment bot packets while API and worker roll over.
    if (name.startsWith("[BOT] ") || /^gbot-(greedy|classic|lucky|teen)-\d+$/.test(id)) {
      bots.push(name.replace(/^\[BOT\]\s*/, "") || "Automated player");
    }
  }
  return { humanCount: participants.size - bots.length, bots: bots.sort() };
}
