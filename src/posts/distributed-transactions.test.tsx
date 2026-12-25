/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TwoPhases } from "./distributed-transactions";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (what: "button" | "input") => {
  const control = document.querySelector(what);
  await act(async () => void fireEvent.click(control!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** The newest entry of the log is first, and the two databases are last. */
const rows = () => {
  const all = texts(".row text");
  return [all[0], ...all.slice(-2)];
};
const accounts = () => texts(".tile text").join(" ");
const says = () => document.querySelector(".pieces-now")!.textContent;

const promised = ["pay9 COMMIT", "pay9 PREPARED", "pay9 COMMITTED"];
const agreed = ["pay9 COMMIT", "pay9 COMMITTED", "pay9 COMMITTED"];

describe("a payment in two databases", () => {
  beforeEach(() => void render(<TwoPhases />));
  afterEach(cleanup);

  it("opens with a promise that nobody has answered", () => {
    expect(rows()).toEqual(promised);
    expect(accounts()).toBe("1 $800 locked 2 $350");
    expect(texts(".flight text")).toEqual(["−$20"]);
    expect(texts(".place[data-note]")).toContain("stopped");
    expect(says()).toContain("its row stays locked");
  });
  it("stays like that however often the coordinator stops", async () => {
    for (let run = 0; run < 2; run += 1) {
      await press("button");
      expect(rows()).toEqual(promised);
      expect(accounts()).toBe("1 $800 locked 2 $350");
      expect(texts(".flight text")).toEqual(["−$20"]);
      expect(texts(".typed[data-answer]")).toEqual([]);
    }
  });
  it("goes on when the coordinator is back and has read its log", async () => {
    await press("input");
    expect(rows()).toEqual(agreed);
    expect(accounts()).toBe("1 $730 2 $350");
    expect(texts(".flight text")).toEqual([]);
    expect(texts(".typed[data-answer]")).toEqual(["Query OK, 1 row affected"]);
    expect(texts(".place[data-note]")).not.toContain("stopped");
  });
  it("locks nothing for long when the coordinator doesn’t stop", async () => {
    await press("input");
    await press("button");
    expect(rows()).toEqual(agreed);
    expect(accounts()).toBe("1 $730 2 $350");
    expect(says()).toContain("at once");
    await press("input");
    expect(rows()).toEqual(promised);
  });
});
