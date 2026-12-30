import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { GreedySnapshot } from "@/types/greedy";
import {
  GREEDY_CLASSIC_GAME_DEFINITION,
  GREEDY_GAME_DEFINITION,
  LUCKY_77_GAME_DEFINITION,
  useGreedyGame,
} from "./use-greedy-game";

vi.mock("@/lib/socket", () => ({ getGameSocket: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const getSnapshot = vi.fn<() => Promise<GreedySnapshot>>();
const placeBet = vi.fn();

function snapshot(drawing = false): GreedySnapshot {
  const config = {
    id: "cfg",
    version: 1,
    betting_duration_ms: 30000,
    lock_duration_ms: 1000,
    drawing_duration_ms: 10000,
    result_duration_ms: 5000,
    min_bet: "1",
    max_single_bet: "10",
    max_round_bet: "100",
    options: [],
    chip_values: [],
  };
  return {
    server_time: new Date().toISOString(),
    game: { code: "greedy", name: "Greedy", status: "active" },
    runtime: { status: "running", revision: "1" },
    active_config: config,
    round: {
      ...config,
      config_version_id: config.id,
      id: "a",
      round_number: "1",
      status: drawing ? "drawing" : "betting_locked",
      betting_started_at: null,
      betting_ends_at: null,
      drawing_started_at: drawing ? new Date().toISOString() : null,
      lock_ends_at: new Date(Date.now() + 500).toISOString(),
      result_reveal_at: drawing ? new Date(Date.now() + 10000).toISOString() : null,
      bettors: [],
      result: null,
    },
    wallet: { id: "w", version: 1, balance: "0" } as GreedySnapshot["wallet"],
    my_bets: [],
    recent_history: [],
  };
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function start(status: number, game = GREEDY_GAME_DEFINITION) {
  getSnapshot.mockResolvedValueOnce(snapshot()).mockRejectedValue(new ApiError("read failed", status));
  const definition = { ...game, api: { getSnapshot, placeBet } };
  function Board() {
    const model = useGreedyGame(definition);
    return model.snapshot?.round?.status;
  }
  act(() => root.render(<Board />));
  await advance(32);
  await advance(800);
  expect(getSnapshot).toHaveBeenCalledTimes(2);
}

beforeEach(() => {
  vi.useFakeTimers();
  getSnapshot.mockReset();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  expect(placeBet).not.toHaveBeenCalled();
});

it.each([0, 408, 503])("retries at most twice after a failed deadline read (%i)", async (status) => {
  await start(status);
  await advance(9000);
  expect(getSnapshot).toHaveBeenCalledTimes(4);
});

it.each([403, 429])("does not retry a rejected request (%i)", async (status) => {
  await start(status);
  await advance(9000);
  expect(getSnapshot).toHaveBeenCalledTimes(2);
});

it("leaves Lucky 77 recovery unchanged", async () => {
  await start(0, LUCKY_77_GAME_DEFINITION);
  await advance(9000);
  expect(getSnapshot).toHaveBeenCalledTimes(2);
});

it("cancels pending retries when Monk Wheel recovers through another event", async () => {
  await start(0, GREEDY_CLASSIC_GAME_DEFINITION);
  getSnapshot.mockResolvedValueOnce(snapshot(true));
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
  await advance(5000);
  expect(getSnapshot).toHaveBeenCalledTimes(3);
});
