/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("the traces of the loop and of the one query", () => {
  beforeEach(() => void render(<Trips />));
  afterEach(cleanup);

  it("opens with ten queries in 250 ms against one in 35 ms", () => {
    expect(texts(".tally")).toEqual(["10", "250", "1", "35"]);
    const queries = texts("text");
    expect(queries.filter((t) => t === "WHERE id =")).toHaveLength(10);
    expect(queries.filter((t) => t === "WHERE id IN (")).toHaveLength(1);
    const ids = Array.from({ length: 10 }, (_, i) => String(101 + i));
    expect(orders()).toEqual([...ids, ...ids]);
    expect(says()).toContain("ran ten times");
  });
  it("adds a trip to the loop for every order, and hardly any time to the one query", async () => {
    await choose(1);
    expect(texts(".tally")).toEqual(["1", "25", "1", "25"]);
    expect(says()).toContain("With one order, both make one trip.");
    await choose(2);
    expect(texts(".tally")).toEqual(["2", "50", "1", "26"]);
    await choose(5);
    expect(texts(".tally")).toEqual(["5", "125", "1", "29"]);
    expect(orders()).toHaveLength(10);
    await choose(10);
    expect(texts(".tally")).toEqual(["10", "250", "1", "35"]);
  });
});
