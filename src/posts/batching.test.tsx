/** @vitest-environment jsdom */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Idle } from "./batching";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const choose = (when: string) =>
  act(async () => void fireEvent.click(screen.getByLabelText(when)));
const drawn = (part: string) =>
  document.querySelector(`svg.pieces-wide ${part}`)!;
const texts = () =>
  [...document.querySelectorAll("svg.pieces-wide text")].map(
    (t) => t.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;
/** How wide the bar is that shows when the tickets may be answered. */
const allowed = () => Number(drawn(".bar rect").getAttribute("width"));

describe("a day at a provider", () => {
  beforeEach(() => void render(<Idle />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const times = (mode: string) =>
    [
      ...document.querySelectorAll(
        `svg.pieces-wide [data-mode=${mode}] [data-when]`,
      ),
    ].map((el) => el.textContent);
  it("distinguishes accepting a job from receiving its answers", async () => {
    const advance = motionClock();
    await choose("Right away");
    await choose("Within 24 hours");
    await advance(2700);
    expect(times("sync")).toEqual(["12:00:02", "Running", "Waiting"]);
    expect(times("batch")).toEqual(Array(3).fill("Queued"));
    expect(texts()).toContain("ID after 1 s");
    await advance(4800);
    expect(times("sync")).toEqual(["12:00:02", "12:00:04", "12:00:06"]);
    expect(times("batch")).toEqual(Array(3).fill("Queued"));
    await advance(8000);
    expect(times("batch")).toEqual(Array(3).fill("Running"));
    await advance(5000);
    expect(times("batch")).toEqual(Array(3).fill("03:30:04"));
  });

  it("is the day that DeepSeek published", () => {
    const corners = drawn('[data-kind="used"]')
      .getAttribute("d")!
      .match(/[\d.]+ [\d.]+/g)!
      .map((corner) => corner.split(" ").map(Number) as [number, number]);
    const [left, floor] = corners[0]!;
    const right = corners.at(-1)![0];
    const ceiling = Math.min(...corners.map(([, y]) => y));
    const machines = (y: number) => ((floor - y) / (floor - ceiling)) * 278;
    const average = corners
      .slice(1)
      .reduce((sum, [x, y], i) => sum + (x - corners[i]![0]) * machines(y), 0);
    expect(average / (right - left)).toBeCloseTo(226.75);
    const used = corners.slice(1, -1).map(([, y]) => Math.round(machines(y)));
    expect([Math.max(...used), Math.min(...used)]).toEqual([278, 68]);
  });
  it("changes the deadline without changing DeepSeek’s measured load", async () => {
    const curve = drawn('[data-kind="used"]').getAttribute("d");
    const day = allowed();
    expect(texts()).toEqual(
      expect.arrayContaining(["278", "210", "68", "other work"]),
    );
    expect(document.querySelectorAll("svg.pieces-wide .glass")).toHaveLength(2);
    for (const _ of [1, 2]) {
      await choose("Right away");
      expect(texts()).toContain("Due at noon");
      expect(times("batch")).toEqual(Array(3).fill("Queued"));
      expect(says()).toContain("peak demand");
      expect(allowed()).toBeLessThan(day / 50);
      await choose("Within 24 hours");
      expect(allowed()).toBe(day);
      expect(texts()).toContain("24-hour window");
      expect(says()).toContain("can wait");
      expect(drawn('[data-kind="used"]').getAttribute("d")).toBe(curve);
    }
  });
});
