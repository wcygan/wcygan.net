/** @vitest-environment jsdom */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  afterEach(cleanup);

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
  it("gives tickets that can wait the whole day, for half the price", async () => {
    for (const _ of [1, 2]) {
      expect(texts()).toEqual(
        expect.arrayContaining(["$20", "created_at", "expires_at", "free"]),
      );
      expect(says()).toContain("costs half");
      const day = allowed();
      await choose("Right away");
      expect(texts()).toContain("$40");
      expect(texts()).not.toContain("expires_at");
      expect(allowed()).toBeLessThan(day / 50);
      expect(says()).toContain("can’t wait");
      await choose("Within 24 hours");
      expect(allowed()).toBe(day);
    }
  });
});
