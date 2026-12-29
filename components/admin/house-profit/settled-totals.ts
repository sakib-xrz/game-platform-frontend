// The chart includes specials. Pacing figures deliberately exclude them.
export function settledTotals(rows: readonly { wagered: string; profit: string }[]) {
  let wagered = 0n;
  let profit = 0n;
  for (const row of rows) {
    wagered += BigInt(row.wagered);
    profit += BigInt(row.profit);
  }
  return {
    wagered: wagered.toString(),
    profit: profit.toString(),
    rtp_pct: wagered > 0n ? (Number(wagered - profit) / Number(wagered)) * 100 : null,
  };
}
