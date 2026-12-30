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

function Board({
  roundId = "A",
  offset = 0,
  drawing = true,
  winner = 5,
  windowMs = 0,
  awaitingDraw = false,
}) {
  renders++;
  const { board, finishing, delayMs } = useGreedyDrawFocus({
    resultWindowMs: windowMs,
    awaitingDraw,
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
    <section ref={board} data-finishing={finishing} data-delay={delayMs}>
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

it("finishes an interrupted draw before presenting a result, even across a snapshot refresh", () => {
  act(() => root.render(<Board winner={7} />));
  vi.advanceTimersByTime(300);
  const shown = [active()];
  vi.setSystemTime(start + 10000);
  act(() => root.render(<Board winner={7} drawing={false} windowMs={5000} />));
  expect(container.querySelector("[data-finishing=true]")).not.toBeNull();
  for (let frame = 1; frame <= 80; frame++) {
    act(() => {
      vi.advanceTimersByTime(16);
    });
    if (frame === 5) {
      act(() => root.render(<Board winner={7} drawing={false} windowMs={5000} offset={200} />));
    }
    if (!container.querySelector("[data-finishing=true]")) break;
    const current = active();
    if (current !== shown.at(-1)) shown.push(current);
  }
  expect(shown).toEqual(Array.from({ length: 8 - shown[0] }, (_, i) => shown[0] + i));
  expect(container.querySelector("[data-draw-active], [aria-current]")).toBeNull();
  expect(Number(container.querySelector("section")?.dataset.delay)).toBeGreaterThanOrEqual(120);
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps walking after the draw deadline if the socket is late", () => {
  act(() => root.render(<Board />));
  vi.advanceTimersByTime(300);
  const before = active();
  vi.setSystemTime(start + 11000);
  vi.advanceTimersByTime(100);
  expect(active()).toBe(before + 1);
  vi.advanceTimersByTime(900);
  expect(active()).toBe(5);
  expect(vi.getTimerCount()).toBe(0);
});

it("does not replay a draw for a client joining during the result", () => {
  act(() => root.render(<Board drawing={false} windowMs={4000} />));
  expect(container.querySelector("[data-draw-active], [data-finishing=true]")).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels the old animation and its result timer on a new round", () => {
  act(() => root.render(<Board />));
  act(() => root.render(<Board drawing={false} windowMs={1000} />));
  act(() => root.render(<Board roundId="B" />));
  expect(active()).toBe(0);
  act(() => {
    vi.advanceTimersByTime(450);
  });
  expect(active()).toBeGreaterThan(0);
  expect(vi.getTimerCount()).toBe(1);
});

it("never loses the result popup if the browser stops producing frames", () => {
  act(() => root.render(<Board />));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  try {
    act(() => root.render(<Board drawing={false} windowMs={1400} />));
    act(() => {
      vi.advanceTimersByTime(601);
    });
    expect(container.querySelector("[data-draw-active], [data-finishing=true]")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.restoreAllMocks();
  }
});

it("walks from zero when the same round jumps from betting to result without a drawing packet", () => {
  act(() => root.render(<Board drawing={false} awaitingDraw />));
  expect(container.querySelector("[data-draw-active]")).toBeNull();
  vi.setSystemTime(start + 10500);
  act(() => root.render(<Board drawing={false} windowMs={4500} winner={7} />));
  expect(active()).toBe(0);
  act(() => {
    vi.advanceTimersByTime(1200);
  });
  expect(container.querySelector("[data-draw-active], [data-finishing=true]")).toBeNull();
  expect(playSound).toHaveBeenCalledTimes(8);
});

it("starts the first card's dwell on the first visible frame after a blocked commit", () => {
  act(() => root.render(<Board drawing={false} awaitingDraw />));
  act(() => root.render(<Board drawing={false} windowMs={5000} winner={7} />));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  try {
    vi.advanceTimersByTime(480);
  } finally {
    hidden.mockRestore();
  }
  vi.advanceTimersByTime(16 + 80);
  expect(active()).toBe(0);
  vi.advanceTimersByTime(16);
  expect(active()).toBe(1);
});
