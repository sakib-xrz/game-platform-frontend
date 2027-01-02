import type { BetResponse } from "@/types/greedy";

// The private accepted event carries the same receipt as the HTTP response.
// If it arrives first, a slow/lost response must not cause a second POST.
export function betConfirmation(requestId: string, roundId: string, optionId: string, amount: bigint) {
  let resolve!: (receipt: BetResponse) => void;
  const accepted = new Promise<BetResponse>(done => { resolve = done; });
  return {
    requestId, roundId, optionId, amount,
    confirm(receipt: BetResponse) {
      if (receipt.client_request_id !== requestId || receipt.round_id !== roundId ||
          receipt.option_id !== optionId || receipt.amount !== amount.toString()) return false;
      resolve(receipt);
      return true;
    },
    waitFor(response: Promise<BetResponse>) {
      return Promise.race([accepted, response]);
    },
  };
}
