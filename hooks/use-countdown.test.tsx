import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCountdown, useCountdownActive } from "./use-countdown";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let renders = 0;

function Active({ target }: { target: string | null }) {
  renders += 1;
  const active = useCountdownActive(target, 0);
  return <span>{active ? "open" : "closed"}</span>;
}

function Remaining({ target }: { target: string | null }) {
  renders += 1;
  const ms = useCountdown(target, 0);
  return <span>{Math.ceil(ms / 1000)}</span>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T10:00:00.000Z"));
  container = document.createElement("div");
  root = createRoot(container);
  renders = 0;
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useCountdownActive", () => {
  it("is open until the deadline and flips exactly once, without 100 ms re-renders", () => {
    act(() => root.render(<Active target="2026-12-29T10:00:05.000Z" />));
    expect(container.textContent).toBe("open");
    const before = renders;
    act(() => vi.advanceTimersByTime(4_900));
    expect(container.textContent).toBe("open");
    expect(renders).toBe(before);
    act(() => vi.advanceTimersByTime(200));
    expect(container.textContent).toBe("closed");
    expect(renders).toBe(before + 1);
  });

  it("is closed for a past deadline or none", () => {
    act(() => root.render(<Active target="2026-12-29T09:59:00.000Z" />));
    expect(container.textContent).toBe("closed");
    act(() => root.render(<Active target={null} />));
    expect(container.textContent).toBe("closed");
  });
});

describe("useCountdown", () => {
  it("counts down and stops re-rendering once it reaches 0", () => {
    act(() => root.render(<Remaining target="2026-12-29T10:00:02.000Z" />));
    expect(container.textContent).toBe("2");
    act(() => vi.advanceTimersByTime(1_500));
    expect(container.textContent).toBe("1");
    act(() => vi.advanceTimersByTime(600));
    expect(container.textContent).toBe("0");
    const at_zero = renders;
    act(() => vi.advanceTimersByTime(10_000));
    expect(renders).toBe(at_zero);
  });
});
