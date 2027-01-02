import { expect, it, vi } from "vitest";
import { betConfirmation } from "./bet-confirmation";

const receipt = {
  client_request_id: "request", bet_id: "bet", round_id: "r", option_id: "o",
  amount: "10", wallet_balance: "100", wallet_version: 3, accepted_at: "2027-01-02T00:00:00Z",
};

it("accepts the matching private receipt even if the HTTP response is lost", async () => {
  const tap = betConfirmation("request", "r", "o", 10n);
  let fail!: (error: Error) => void;
  const retry = vi.fn();
  const pending = tap.waitFor(new Promise((_, reject) => { fail = reject; })).catch(retry);
  expect(tap.confirm(receipt)).toBe(true);
  await expect(pending).resolves.toEqual(receipt);
  fail(Error("HTTP timeout"));
  await Promise.resolve();
  expect(retry).not.toHaveBeenCalled();
});

it("keeps unrelated receipts separate and propagates a real rejection", async () => {
  const tap = betConfirmation("request", "r", "o", 10n);
  for (const key of ["round_id", "option_id", "amount", "client_request_id"]) {
    expect(tap.confirm({ ...receipt, [key]: "other" })).toBe(false);
  }
  await expect(tap.waitFor(Promise.reject(Error("closed")))).rejects.toThrow("closed");
});

it("accepts HTTP first without requiring a socket and ignores late duplicates", async () => {
  const tap = betConfirmation("request", "r", "o", 10n);
  const done = tap.waitFor(Promise.resolve(receipt));
  await expect(done).resolves.toEqual(receipt);
  tap.confirm({ ...receipt, wallet_version: 2 });
  await expect(done).resolves.toEqual(receipt);
});
