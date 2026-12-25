/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Gossip } from "./gossip-protocols";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (what: Element) => act(async () => void fireEvent.click(what));
const add = () => document.querySelector("button")!;
const crash = () => document.querySelector("input")!;
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** Where the bar of each node starts, from the top down. */
const starts = () =>
  [...document.querySelectorAll("svg.pieces-wide .bar rect")].map((bar) =>
    Number(bar.getAttribute("x")),
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("eight nodes that gossip", () => {
  beforeEach(() => void render(<Gossip />));
  afterEach(cleanup);

  it("opens with all eight in the know after two seconds", () => {
    expect(texts(".typed")[0]).toBe("10.0.0.8");
    expect(texts(".typed")).toHaveLength(8);
    // Seven list it, and the eighth is the one that joins.
    expect(texts(".bar text")).toEqual([
      "joins",
      ...Array(7).fill("/10.0.0.8"),
    ]);
    expect(texts(".tally")).toEqual(["1", "4", "8"]);
    // Nobody hears it twice, so seven arrows are enough.
    expect(document.querySelectorAll("svg.pieces-wide .lit")).toHaveLength(7);
    expect(says()).toContain("All eight know about 10.0.0.8");
  });

  it("reaches the other seven when 10.0.0.1 crashes", async () => {
    const before = starts();
    await press(crash());
    expect(texts(".aside")).toContain("crashed");
    expect(texts(".tally")).toEqual(["1", "3", "6", "7"]);
    expect(says()).toContain("The other seven all know");
    // 10.0.0.2 and 10.0.0.3 now hear it from another node, a little later.
    const after = starts();
    expect(after[2]).toBeGreaterThan(before[2]!);
    expect(after[3]).toBeGreaterThan(before[3]!);
    expect(after.toSpliced(2, 2)).toEqual(before.toSpliced(2, 2));
  });

  it("works again and again", async () => {
    await press(add());
    await press(add());
    expect(texts(".tally")).toEqual(["1", "4", "8"]);
    await press(crash());
    await press(add());
    expect(texts(".tally")).toEqual(["1", "3", "6", "7"]);
    await press(crash());
    expect(texts(".tally")).toEqual(["1", "4", "8"]);
    expect(texts(".aside")).not.toContain("crashed");
  });
});
