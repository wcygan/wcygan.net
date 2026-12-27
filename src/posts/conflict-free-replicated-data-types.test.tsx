/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { count, exchange, merge, total } from "./g-counter";
import { motionClock } from "./test-clock";
import { Counter } from "./conflict-free-replicated-data-types";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (label: string) =>
  act(async () => {
    const button = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === label,
    )!;
    fireEvent.click(button);
  });
const all = (what: string) => [
  ...document.querySelectorAll(`svg.pieces-wide ${what}`),
];
const words = (what: string) => all(what).map((t) => t.textContent);
const totals = () =>
  all("[data-total]").map((e) => Number(e.getAttribute("data-total")));
const counts = () => words(".tile text").map(Number);
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("a grow-only counter", () => {
  const a = { A: 3, B: 1 },
    b = { A: 2, B: 4 },
    c = { A: 8, B: 2 };
  it("increments only one entry on the local server", () => {
    expect(count({ A: a, B: b }, "B")).toEqual({ A: a, B: { A: 2, B: 5 } });
  });
  it("takes the maximum in each place regardless of order or duplicates", () => {
    expect(total(merge(a, b))).toBe(7);
    expect(merge(a, b)).toEqual(merge(b, a));
    expect(merge(merge(a, b), c)).toEqual(merge(a, merge(b, c)));
    const messages = { A: a, B: b };
    const joined = exchange(messages, messages);
    expect(exchange(joined, messages)).toEqual(joined);
  });
});
describe("a counter on two servers", () => {
  beforeEach(() => void render(<Counter />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it("keeps the original messages beside the result of the merge", () => {
    expect(words("[data-message]")).toEqual(["[3,1]", "[2,4]"]);
    expect(words(".etched")).toContain("B = max(1, 4) = 4");
    expect(words(".etched")).toContain("A = max(2, 3) = 3");
    expect(counts()).toEqual([3, 4, 3, 4]);
    expect(totals()).toEqual([7, 7]);
    expect(all(".check")).toHaveLength(2);
    expect(says()).toContain("3 + 4 = 7");
  });
  it("credits each visit on arrival and merges one snapshot at a time", async () => {
    const advance = motionClock();
    await press("Count more views");
    await advance(1600);
    expect(all("[data-views] .event").length).toBeGreaterThan(0);
    expect(totals()).toEqual([7, 7]);
    await advance(3000);
    expect(totals()).toEqual([11, 8]);
    expect(counts()).toEqual([7, 4, 3, 5]);
    await advance(3500);
    expect(totals()).toEqual([11, 12]);
    expect(words("[data-message]")).toEqual(["[7,4]", "[3,5]"]);
    await advance(3500);
    expect(totals()).toEqual([12, 12]);
    expect(says()).toContain("7 + 5 = 12");
  });
  it("counts every view once over multiple exchanges", async () => {
    let before = 7;
    for (const extra of [5, 4, 8, 4, 5, 4]) {
      await press("Count more views");
      before += extra;
      expect(totals()).toEqual([before, before]);
      expect(counts().slice(0, 2)).toEqual(counts().slice(2));
      expect(all(".event")).toHaveLength(0);
    }
  });
  it("receives the original messages again without losing or double-counting any views", async () => {
    for (let i = 0; i < 2; i++) {
      await press("Send it again");
      expect(says()).toContain("stays at 7");
      expect(totals()).toEqual([7, 7]);
      expect(words("[data-message]")).toEqual(["[3,1]", "[2,4]"]);
      expect(words(".etched")).toContain("B = max(4, 4) = 4");
    }
    await press("Count more views");
    expect(totals()).toEqual([12, 12]);
    await press("Send it again");
    expect(totals()).toEqual([12, 12]);
  });
});
