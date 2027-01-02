import { expect, it } from "vitest";
import { defaultTiming, roundAverages, timingFields } from "./round-timing";

it("keeps the four admin inputs in betting, lock, draw, result order", () => {
  expect(timingFields.map(({name}) => defaultTiming[name])).toEqual([30000, 1000, 10000, 5000]);
});

function round(number: number, start: number, end: number | null, id = "active") {
  return {
    round_number: String(number),
    status: end === null ? "betting_open" : "closed",
    config_version: { id, version: 1 },
    betting_started_at: new Date(start).toISOString(),
    closed_at: end === null ? null : new Date(end).toISOString(),
  };
}

it("measures the actual gap and start-to-start cycle for this config only", () => {
  const data = [round(4, 94000, null), round(3, 47000, 93700), round(2, 0, 46800), round(1, -70000, -400, "previous")];
  expect(roundAverages(data, "active")).toEqual({count: 2, gap: 250, cycle: 47000});
});

it("ignores missing, unfinished and invalid intervals", () => {
  expect(roundAverages([round(5, 70000, null), round(3, 60000, 75000), round(2, 55000, null), round(1, 0, 56000)], "active")).toBeNull();
});
