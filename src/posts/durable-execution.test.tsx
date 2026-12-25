/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Resume } from "./durable-execution";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const crash = (when: string) =>
  act(async () => {
    const label = [...document.querySelectorAll("label")].find(
      (l) => l.textContent === when,
    )!;
    fireEvent.click(label.querySelector("input")!);
  });
const rows = (kind: string) =>
  [...document.querySelectorAll(`svg.pieces-wide .row${kind}`)].map((row) =>
    [...row.querySelectorAll("text")].map((cell) => cell.textContent).join(" "),
  );
const says = () => document.querySelector(".pieces-now")!.textContent;
const charged = () => rows("").filter((row) => row.startsWith("$50"));

describe("an order whose worker crashes", () => {
  beforeEach(() => void render(<Resume />));
  afterEach(cleanup);

  it("opens with two results from the history, and one line that ran", () => {
    const [read, ran] = [
      rows("[data-second]"),
      rows(":not([data-second])[data-hot]"),
    ];
    expect(read).toEqual([
      "await chargeCard() paid",
      "await startPlan() active",
      "5 6 7 chargeCard paid",
      "11 12 13 startPlan active",
    ]);
    expect(ran).toEqual([
      "await sendReceipt() sent",
      "20 21 22 sendReceipt sent",
    ]);
    expect(charged()).toHaveLength(1);
  });
  it("charges the card twice if Worker 1 crashes before event 7", async () => {
    await crash("Before event 7");
    expect(charged()).toHaveLength(2);
    expect(rows("")).toContain("5 6 7 chargeCard paid");
    expect(says()).toContain("charged twice");
  });
  it("charges it once if both requests have the same key", async () => {
    await crash("Before event 7, with a key");
    expect(charged()).toEqual(["$50 key 42 succeeded"]);
    expect(says()).toContain("charged once");
  });
  it("comes back to the first story", async () => {
    const before = document.querySelector("figure")!.innerHTML;
    await crash("Before event 7");
    await crash("After event 13");
    expect(document.querySelector("figure")!.innerHTML).toBe(before);
  });
});
