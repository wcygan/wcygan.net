/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Pipeline } from "./change-data-capture";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (...names: string[]) => {
  for (const name of names) {
    const control =
      name === "Search is running"
        ? document.querySelector("input")
        : [...document.querySelectorAll("button")].find(
            (b) => b.textContent === name,
          );
    expect(control, name).toBeTruthy();
    await act(async () => void fireEvent.click(control!));
  }
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;
const number = (of: Element, name: string) => Number(of.getAttribute(name));
/** The numbers of the changes beside which the marks of the cache and search are. */
const readTo = () =>
  [...document.querySelectorAll("svg.pieces-wide .mark")].map((mark) => {
    const row = [...document.querySelectorAll("svg.pieces-wide .row")].find(
      (row) => {
        const line = row.querySelector("rect")!;
        const middle = number(line, "y") + number(line, "height") / 2;
        return (
          Math.abs(middle - number(mark, "cy")) < 1 &&
          /^\d+ \{/.test(row.textContent!)
        );
      },
    );
    return parseInt(row!.textContent!);
  });

describe("a change on its way to the cache and search", () => {
  beforeEach(() => void render(<Pipeline />));
  afterEach(cleanup);

  it("opens with a change that search hasn't read yet", () => {
    expect(readTo()).toEqual([7, 6]);
    // In the table, the log, the topic and the cache, but not in search.
    expect(texts(".row[data-hot] text").toSorted()).toEqual([
      "0/16E9058 42 'pro'",
      "42 'pro'",
      "42 'pro'",
      '7 {"id":42,"plan":"pro"}',
    ]);
  });
  it("brings every change to both, in the same order", async () => {
    await press("Change a plan");
    expect(readTo()).toEqual([8, 8]);
    await press("Change a plan", "Change a plan");
    expect(readTo()).toEqual([10, 10]);
    // The table, the cache and search now have the same three rows.
    const plans = texts(".row text").filter((t) => /^\d+ '/.test(t!));
    expect(plans).toHaveLength(9);
    expect(plans.slice(3, 6)).toEqual(plans.slice(0, 3));
    expect(plans.slice(6)).toEqual(plans.slice(0, 3));
  });
  it("goes on without search, which later reads all that it missed", async () => {
    await press("Search is running");
    expect(says()).toBe("Search is down. It has read up to number 6.");
    await press("Change a plan");
    expect(readTo()).toEqual([8, 6]);
    expect(says()).toContain("Kafka keeps 7 and 8 for search.");
    await press("Change a plan");
    expect(says()).toContain("Kafka keeps 7 to 9 for search.");
    await press("Search is running");
    expect(readTo()).toEqual([9, 9]);
  });
});
