/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Resume } from "./durable-execution";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const crash = (when: string) =>
  act(async () => {
    const label = [...document.querySelectorAll("label")].find(
      (l) => l.textContent === when,
    )!;
    fireEvent.click(label.querySelector("input")!);
  });
const all = (what: string, where = "wide") => [
  ...document.querySelectorAll<SVGGElement>(`svg.pieces-${where} ${what}`),
];
const textOf = (row: Element) => row.textContent!.replace(/\s+/g, " ").trim();
const rows = (kind: string) => all(`.row${kind}`).map(textOf);
const says = () => document.querySelector(".pieces-now")!.textContent;
const charged = (where?: string) =>
  all(".row", where)
    .map(textOf)
    .filter((row) => row.startsWith("$50"));
/** The ways that the last sentence is about. */
const used = () => all(".wire[data-lit]").map((w) => "second" in w.dataset);

describe("an order whose worker crashes", () => {
  beforeEach(() => void render(<Resume />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it("passes tasks through the server and persists results before replay", async () => {
    expect(all("[data-kind=service]").map(textOf)).toContain("Temporal Server");
    expect(all("[data-kind=database]").map(textOf)).toEqual(["MySQL"]);
    expect(all("[data-kind=queue]").map(textOf)).toEqual(["Task Queue"]);
    const advance = motionClock();
    await crash("Before event 7");
    await crash("After event 13");
    const tasks = new Set<string>(),
      history = new Set<string>();
    for (let t = 0; t < 44000; t += 100) {
      await advance(100);
      const task = all("[data-task]")[0]!.dataset.task!;
      const current = textOf(all("[data-last-event]")[0]!);
      if (task !== "empty") tasks.add(task);
      if (task === "Replay") {
        expect(current).toBe("Event 13");
        expect(charged()).toHaveLength(1);
      }
      history.add(current);
    }
    expect([...tasks]).toEqual([
      "placeOrder",
      "chargeCard",
      "startPlan",
      "Replay",
      "sendReceipt",
    ]);
    expect([...history]).toEqual([
      "Not started",
      "Event 1",
      "Event 5",
      "Event 7",
      "Event 11",
      "Event 13",
      "Event 20",
      "Event 22",
    ]);
    expect(charged()).toHaveLength(1);
    expect(rows("[data-second]")).toContain("await startPlan()");
  });

  it("opens with two results from the history, and one line that ran", () => {
    expect(rows("[data-second]")).toEqual([
      "5–7 chargeCard paid",
      "11–13 startPlan active",
      "await chargeCard()",
      "await startPlan()",
    ]);
    expect(rows(":not([data-second])[data-hot]")).toEqual([
      "20–22 sendReceipt sent",
      "await sendReceipt()",
    ]);
    // Worker 1 has done two lines, and Worker 2 has the results of all three.
    expect(all(".check")).toHaveLength(2 + 3);
    expect(all("[data-kind='service'][data-down]").map(textOf)).toEqual([
      "Worker 1crashed",
    ]);
    expect(used().filter(Boolean)).toHaveLength(2);
    expect(charged()).toEqual(["$50 succeeded"]);
  });
  it("charges the card twice if Worker 1 crashes before event 7", async () => {
    const description = () =>
      document.querySelector("figure")!.getAttribute("aria-label");
    const setup = description();
    await crash("Before event 7");
    // The figure describes the setup. The live sentence announces the outcome.
    expect(description()).toBe(setup);
    expect(setup).toContain("records each charge");
    expect(charged()).toEqual(["$50 succeeded", "$50 succeeded"]);
    expect(charged("narrow")).toEqual(["$50", "$50"]);
    expect(rows("")).toContain("5–7 chargeCard paid");
    expect(used()).toEqual([false, false]);
    expect(says()).toContain("charged twice");
  });
  it("charges it once if both requests have the same key", async () => {
    await crash("Before event 7, with a key");
    expect(charged()).toEqual(["$50 key 42 succeeded"]);
    expect(charged("narrow")).toEqual(["$50 key 42"]);
    expect(says()).toContain("charged once");
  });
  it("comes back to the first story", async () => {
    const figure = document.querySelector("figure")!;
    const before = figure.cloneNode(true);
    await crash("Before event 7");
    expect(figure.isEqualNode(before)).toBe(false);
    await crash("After event 13");
    expect(figure.isEqualNode(before)).toBe(true);
  });
});
