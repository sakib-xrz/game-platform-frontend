import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useGreedyDrawFocus } from "./use-greedy-draw-focus";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const start = Date.parse("2026-12-30T13:00:00Z");
const options = Array.from({ length: 8 }, (_, id) => ({ id: String(id) }));
const playSound = vi.fn();
let container: HTMLDivElement;
let root: Root;
let renders: number;

function Board({ roundId = "A", offset = 0, drawing = true, winner = 5 }) {
  renders++;
  const ref = useGreedyDrawFocus({
    isDrawing: drawing,
    roundId,
    durationMs: 10000,
    drawingStartedAt: new Date(start).toISOString(),
    resultRevealAt: new Date(start + 10000).toISOString(),
    serverOffsetMs: offset,
    winningOptionIndex: winner,
    options,
    playSound,
  });
  return (
    <section ref={ref}>
      {options.map(({ id }) => (
        <div key={id} data-draw-index={id}>
          <button />
        </div>
      ))}
    </section>
  );
}

function active() {
  const nodes = container.querySelectorAll("[data-draw-active]");
  expect(nodes).toHaveLength(1);
  expect(nodes[0].querySelector("button")?.getAttribute("aria-current")).toBe("step");
  return Number(nodes[0].getAttribute("data-draw-index"));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(start);
  playSound.mockClear();
  renders = 0;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

it("advances without screen renders and survives a corrected server clock and winner", () => {
  act(() => root.render(<Board />));
  const shown = [active()];
  for (let i = 1; i < 625; i++) {
    vi.advanceTimersByTime(16);
    if (i === 180) act(() => root.render(<Board offset={430} winner={7} />));
    const index = active();
    if (index !== shown.at(-1)) shown.push(index);
  }
  expect(renders).toBe(2);
  expect(shown).toEqual(shown.map((_, i) => i % 8));
  expect(shown.at(-1)).toBe(7);
  expect(playSound).toHaveBeenCalledTimes(shown.length);
  act(() => root.render(<Board drawing={false} />));
  expect(container.querySelector("[data-draw-active], [aria-current]")).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("resets on a different round even if timestamps repeat", () => {
  act(() => root.render(<Board />));
  vi.advanceTimersByTime(600);
  expect(active()).toBeGreaterThan(0);
  act(() => root.render(<Board roundId="B" />));
  expect(active()).toBe(0);
});

it("clears an unfinished light instead of jumping on a missed deadline", () => {
  act(() => root.render(<Board />));
  vi.advanceTimersByTime(300);
  const ticks = playSound.mock.calls.length;
  vi.setSystemTime(start + 11000);
  vi.advanceTimersByTime(100);
  expect(playSound).toHaveBeenCalledTimes(ticks);
  expect(container.querySelector("[data-draw-active], [aria-current]")).toBeNull();
});
