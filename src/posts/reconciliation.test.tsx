/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Repair } from "./reconciliation";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (what: "button" | "input") => {
  const control = document.querySelector(what);
  await act(async () => void fireEvent.click(control!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map((t) =>
    t.textContent!.replace(/\s+/g, " "),
  );
/** Product 3 in the trusted data, in the lake’s copy, and in MySQL. */
const product = () => texts(".row text").filter((row) => /^3 \d/.test(row));
/** What is in Kafka. */
const repair = () => texts(".row text").filter((row) => /^3 s/.test(row));
/** How each product compares, from the first to the last. */
const signs = () => texts("text").filter((t) => /^[=≠]$/.test(t));
const changed = () => texts(".count .total");
const checks = () => texts(".check").length;
const says = () => document.querySelector(".pieces-now")!.textContent;
const session = () => document.querySelector(".pieces-session")!.textContent;

describe("the repair of one row", () => {
  beforeEach(() => void render(<Repair />));
  afterEach(cleanup);

  it("opens with the one row that differs, and its repair", () => {
    expect(product()).toEqual(["3 31", "3 13", "3 31"]);
    expect(signs()).toEqual(["=", "=", "≠", "=", "="]);
    expect(repair()).toEqual(["3 stock = 31"]);
    expect(changed()).toEqual(["1"]);
    expect(checks()).toBe(0);
    expect(says()).toContain("Only product 3 differs");
    // Trino prints the row that should be there, and nothing else.
    expect(session()).toContain("3 |    31 (1 row)");
  });
  it("may set the stock as often as it likes", async () => {
    for (let run = 0; run < 2; run += 1) {
      await press("button");
      expect(product()).toEqual(["3 31", "3 31", "3 31"]);
      expect(signs()).toEqual(["=", "=", "=", "=", "="]);
      expect(changed()).toEqual(["0"]);
      expect(says()).toContain("no difference");
      expect(session()).toContain("(0 rows)");
      expect(checks()).toBe(1);
    }
  });
  it("must not add what is missing twice", async () => {
    await press("input");
    for (let run = 0; run < 2; run += 1) {
      expect(product()).toEqual(["3 31", "3 49", "3 49"]);
      expect(signs()).toEqual(["=", "=", "≠", "=", "="]);
      expect(repair()).toEqual(["3 stock + 18"]);
      expect(changed()).toEqual(["1"]);
      expect(says()).toContain("product 3 again");
      expect(session()).toContain("(1 row)");
      expect(checks()).toBe(0);
      await press("button");
    }
    await press("input");
    expect(product()).toEqual(["3 31", "3 31", "3 31"]);
    expect(checks()).toBe(1);
  });
});
