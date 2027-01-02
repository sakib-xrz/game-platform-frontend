import { afterEach, expect, it, vi } from "vitest";
import type { Socket } from "socket.io-client";
import { watchServerRestart } from "./socket";

function setup() {
  vi.useFakeTimers();
  const client = { on: vi.fn(), off: vi.fn(), connect: vi.fn(), active: false, connected: false };
  const stop = watchServerRestart(client as unknown as Socket);
  return { client, stop, disconnect: client.on.mock.calls[0][1] };
}

afterEach(() => vi.useRealTimers());

it("rejoins once after explicit server shutdown without resubmitting bets", () => {
  const { client, disconnect } = setup();
  disconnect("io server disconnect");
  disconnect("io server disconnect");
  expect(client.connect).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1500);
  expect(client.connect).toHaveBeenCalledOnce();
});

it("leaves network reconnects to Socket.IO and cancels a retry on navigation", () => {
  const { stop, client, disconnect } = setup();
  disconnect("transport close");
  disconnect("io client disconnect");
  expect(vi.getTimerCount()).toBe(0);
  disconnect("io server disconnect");
  stop();
  vi.advanceTimersByTime(2000);
  expect(client.off).toHaveBeenCalledWith("disconnect", disconnect);
  expect(client.connect).not.toHaveBeenCalled();
});

it("does not open a second connection if recovery is already underway", () => {
  const { client, disconnect } = setup();
  disconnect("io server disconnect");
  client.active = true;
  vi.advanceTimersByTime(1500);
  expect(client.connect).not.toHaveBeenCalled();
});
