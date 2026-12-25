/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Counter } from "./conflict-free-replicated-data-types";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (label: string) =>
  act(async () => {
    const button = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === label,
    )!;
    fireEvent.click(button);
  });
const numbers = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map((t) =>
    Number(t.textContent),
  );
/** What each machine says at the start, after counting, and in the end. */
const totals = () => {
  const all = numbers(".tally");
  return { A: all.slice(0, 3), B: all.slice(3) };
};
/** The two numbers that A and B have in the end. */
const kept = () => {
  const all = numbers(".tile text");
  return { A: all.slice(6, 8), B: all.slice(14, 16) };
};
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("a counter on two machines", () => {
  beforeEach(() => void render(<Counter />));
  afterEach(cleanup);

  it("opens with 4 and 6, and then 7 on both", () => {
    expect(totals()).toEqual({ A: [3, 4, 7], B: [3, 6, 7] });
    expect(kept()).toEqual({ A: [3, 4], B: [3, 4] });
    expect(says()).toContain("both say 7");
  });

  it("counts every view once, time after time", async () => {
    let before = 7;
    for (let i = 0; i < 6; i++) {
      await press("Count more views");
      const { A, B } = totals();
      const [start, a, end] = A as [number, number, number];
      expect(start).toBe(before);
      expect(B[0]).toBe(before);
      // All that A has counted since then, and all that B has.
      expect(end).toBe(before + (a - before) + (B[1]! - before));
      expect(B[2]).toBe(end);
      expect(kept().A).toEqual(kept().B);
      before = end;
    }
  });

  it("changes nothing when the same message comes again", async () => {
    const before = { totals: totals(), kept: kept() };
    await press("Send it again");
    expect(says()).toContain("nothing changes");
    await press("Send it again");
    expect({ totals: totals(), kept: kept() }).toEqual(before);
    await press("Count more views");
    expect(totals().A).toEqual([7, 11, 12]);
    expect(says()).toContain("both say 12");
  });
});
