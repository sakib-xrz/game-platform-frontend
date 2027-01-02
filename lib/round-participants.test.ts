import { describe, expect, it } from "vitest";
import { cleanDisplayName, playerDisplayName } from "./player-display";
import { roundParticipants } from "./round-participants";
import { teenPattiPlayerName } from "./teen-patti-player-display";

describe("roundParticipants and player display names", () => {
  it("lists all participants uniformly and keeps badge count identical to list length", () => {
    const result = roundParticipants(
      [
        { user_id: "p1", round_id: "r-now", display_name: "Player abc", total_amount: "100" },
        { user_id: "p1", round_id: "r-now", total_amount: "50" },
        { user_id: "stale-user", round_id: "r-old", display_name: "Old Round", total_amount: "500" },
        { user_id: "gbot-classic-01", round_id: "r-now", display_name: "Tanvir Ahmed", total_amount: "200" },
        { user_id: "gbot-classic-01", round_id: "r-now", total_amount: "300" },
        { user_id: "bot-id", round_id: "r-now", display_name: "[BOT] Nusrat Jahan", total_amount: "500" },
        { user_id: "gbot-teen-03", round_id: "r-now", display_name: "[BOT] Mahmudul Hasan", total_amount: "1000" },
        { user_id: "gbot-lucky-09", round_id: "r-now", display_name: null, total_amount: "100" },
      ],
      { roundId: "r-now", currentUserId: "p1", currentUserName: "Sakib" },
    );

    expect(result.count).toBe(result.players.length);
    expect(result).toEqual({
      count: 5,
      players: [
        { id: "p1", name: "Sakib", isCurrentUser: true, totalAmount: "150" },
        { id: "gbot-classic-01", name: "Tanvir Ahmed", isCurrentUser: false, totalAmount: "500" },
        { id: "bot-id", name: "Nusrat Jahan", isCurrentUser: false, totalAmount: "500" },
        { id: "gbot-teen-03", name: "Mahmudul Hasan", isCurrentUser: false, totalAmount: "1000" },
        { id: "gbot-lucky-09", name: "Player 09", isCurrentUser: false, totalAmount: "100" },
      ],
    });

    expect(roundParticipants([])).toEqual({ count: 0, players: [] });
  });

  it("includes the current player's optimistic round bet immediately so Teen Patti count and list never diverge", () => {
    const result = roundParticipants(
      [
        { user_id: "gbot-teen-01", round_id: "tp-round-1", display_name: "Rahim Uddin", total_amount: "200" },
      ],
      {
        roundId: "tp-round-1",
        currentUserId: "me-1",
        currentUserName: "Sakib",
        myBets: [
          { round_id: "tp-round-0", amount: "100" },
          { round_id: "tp-round-1", amount: "500" },
        ],
      },
    );

    expect(result.count).toBe(2);
    expect(result.players).toEqual([
      { id: "gbot-teen-01", name: "Rahim Uddin", isCurrentUser: false, totalAmount: "200" },
      { id: "me-1", name: "Sakib", isCurrentUser: true, totalAmount: "500" },
    ]);
  });

  it("strips any legacy [BOT] prefix and hides internal bot user_id prefixes everywhere", () => {
    expect(cleanDisplayName("[BOT] Farhan Kabir")).toBe("Farhan Kabir");
    expect(cleanDisplayName("[bot]   Sadia Islam ")).toBe("Sadia Islam");

    expect(
      playerDisplayName({ user_id: "gbot-greedy-12", display_name: "[BOT] Rahim Uddin" }),
    ).toBe("Rahim Uddin");
    expect(
      playerDisplayName({ user_id: "gbot-greedy-12", display_name: null }),
    ).toBe("Player 12");

    expect(
      teenPattiPlayerName({
        user_id: "gbot-teen-07",
        display_name: "[BOT] Jubayer Rahman",
      }),
    ).toBe("Jubayer Rahman");
    expect(
      teenPattiPlayerName({
        user_id: "gbot-teen-07",
        display_name: null,
      }),
    ).not.toMatch(/bot/i);
  });
});
