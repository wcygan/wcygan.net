/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Trips } from "./n-plus-one-sql-query";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const choose = (n: number) =>
  act(async () => {
    const choice = [1, 2, 5, 10].indexOf(n);
    fireEvent.click(document.querySelectorAll("input")[choice]!);
  });
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** The orders that have arrived, first in the loop and then in the one query. */
const orders = () => texts(".bar[data-hot] text");
/** The functions with a green check mark. */
const checked = () =>
  [...document.querySelectorAll("svg.pieces-wide .check")].map(
    (mark) => mark.parentElement!.querySelector(".title")!.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("the traces of the loop and of the one query", () => {
  beforeEach(() => void render(<Trips />));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens with ten queries in 250 ms against one in 35 ms", () => {
    expect(texts(".tally")).toEqual(["10", "250", "1", "35"]);
    expect(texts("[data-total]")).toEqual(["430 B", "91 B"]);
    expect(texts("[data-received]")).toEqual(["10 rows", "10 rows"]);
    expect(texts("[data-rows]")).toEqual(["1 row · 10 B", "10 rows · 100 B"]);
    const queries = texts("text");
    expect(queries.filter((t) => t === "WHERE id =")).toHaveLength(10);
    expect(queries.filter((t) => t === "WHERE id IN (")).toHaveLength(1);
    const ids = Array.from({ length: 10 }, (_, i) => String(101 + i));
    expect(orders()).toEqual([...ids, ...ids]);
    expect(says()).toContain("ran ten times");
    expect(checked()).toEqual(["n_plus_one", "batch_query"]);
  });
  it("checks off a function when its last order has arrived, and not before", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    await choose(5);
    const seen = new Map<number, string[]>();
    const directions = new Set<string>();
    for (let time = 0; time < 16_000; time += 100) {
      await act(() => vi.advanceTimersByTimeAsync(100));
      for (const event of document.querySelectorAll(
        "svg.pieces-wide [data-method] .event",
      ))
        directions.add(
          event.closest("[data-method]")!.getAttribute("data-method") +
            (event.hasAttribute("data-second") ? " reply" : " request"),
        );
      const received = texts("[data-received]").map((t) => parseInt(t!, 10));
      expect(received[0]! + received[1]!).toBe(orders().length);
      const before = seen.get(orders().length);
      if (before) expect(checked()).toEqual(before);
      seen.set(orders().length, checked());
    }
    expect(directions).toEqual(
      new Set(["Loop request", "Loop reply", "Batch request", "Batch reply"]),
    );
    // The one query brings five orders together, soon after the loop has one.
    expect([...seen]).toEqual([
      [0, []],
      [1, []],
      [6, ["batch_query"]],
      [7, ["batch_query"]],
      [8, ["batch_query"]],
      [9, ["batch_query"]],
      [10, ["n_plus_one", "batch_query"]],
    ]);
  });
  it("adds a trip to the loop for every order, and hardly any time to the one query", async () => {
    const label = () =>
      document.querySelector("figure")!.getAttribute("aria-label");
    await choose(1);
    expect(label()).toContain("one order. The loop takes 25 milliseconds");
    expect(texts(".tally")).toEqual(["1", "25", "1", "25"]);
    expect(says()).toContain("With one order, both make one trip.");
    await choose(2);
    expect(texts(".tally")).toEqual(["2", "50", "1", "26"]);
    await choose(5);
    expect(label()).toContain("five orders. The loop takes 125 milliseconds");
    expect(label()).toContain("batch takes 29 milliseconds");
    expect(texts(".tally")).toEqual(["5", "125", "1", "29"]);
    expect(orders()).toHaveLength(10);
    await choose(10);
    expect(texts(".tally")).toEqual(["10", "250", "1", "35"]);
    expect(texts("[data-total]")).toEqual(["430 B", "91 B"]);
    expect(texts("[data-received]")).toEqual(["10 rows", "10 rows"]);
    expect(texts("[data-rows]")).toEqual(["1 row · 10 B", "10 rows · 100 B"]);
  });
});
