import { expect, it } from "vitest";
import { roundParticipants } from "./round-participants";

it("counts unique people separately from labelled and legacy bots across multiple bets", () => {
  expect(roundParticipants([
    { user_id: "p1", display_name: "Player abc" }, { user_id: "p1" },
    { user_id: "gbot-classic-01", display_name: "Alias A" },
    { user_id: "gbot-classic-01" },
    { user_id: "bot-id", display_name: "[BOT] Alias B" },
    { user_id: "gbot-teen-03", display_name: "[BOT] Alias C" },
    { user_id: "gbot-like-human" },
  ])).toEqual({ humanCount: 2, bots: ["Alias A", "Alias B", "Alias C"] });
  expect(roundParticipants([])).toEqual({ humanCount: 0, bots: [] });
});
