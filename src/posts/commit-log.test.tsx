/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Replay } from "./commit-log";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (...names: string[]) => {
  for (const name of names) {
    const button = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === name,
    );
    expect(button, name).toBeDefined();
    await act(async () => void fireEvent.click(button!));
  }
};
/** The rows on a chip, as the wide picture shows them. */
const chip = (name: string) => {
  const svg = document.querySelector("svg.pieces-wide")!;
  const names = [...svg.querySelectorAll<SVGTextElement>(".name")];
  const left = Number(
    names.find((n) => n.textContent === name)!.getAttribute("x"),
  );
  const low = name === "Redo log" || name === "Data file";
  return [...svg.querySelectorAll<SVGTextElement>(".row text")]
    .filter(
      (t) =>
        Number(t.getAttribute("x")) === left &&
        Number(t.getAttribute("y")) > 200 === low,
    )
    .map((t) => t.textContent);
};
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("a transaction and a power cut", () => {
  beforeEach(async () => {
    render(<Replay />);
    // To the start, by way of the end.
    await press("Run UPDATE", "Run COMMIT", "Write the page", "Start over");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([false, true])(
    "recovers exactly what reached the drive when power fails (arrived %s)",
    async (arrived) => {
      await press("Run UPDATE");
      let frame: FrameRequestCallback;
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
        frame = next;
        return 1;
      });
      await press("Run COMMIT");
      const board = document.querySelector(".pieces-narrow")!;
      for (let t = 0; t < 9000; t += 100) {
        await act(async () => frame(t));
        if (
          board.querySelector(".event") &&
          !!board.querySelector(".check") === arrived
        )
          break;
      }
      expect(board.querySelector(".event")).toBeTruthy();
      expect(Boolean(board.querySelector(".check"))).toBe(arrived);
      const interrupted = frame!;
      vi.unstubAllGlobals();
      await press("Cut the power");
      await act(async () => interrupted(10000));
      expect(board.querySelector(".event")).toBeNull();
      expect(chip("Redo log")).toEqual(arrived ? ["42 'pro'"] : []);
      expect(chip("Data file")).toContain("42 'free'");
      await press("Turn it back on");
      expect(chip("Page of users")).toContain(
        arrived ? "42 'pro'" : "42 'free'",
      );
      expect(document.querySelector("figure")!.ariaLabel).toContain(
        arrived ? "In memory, 42 pro" : "In memory, 42 free",
      );
    },
  );

  it("puts the change in the log before it is in the data file", async () => {
    await press("Run UPDATE");
    expect(chip("Page of users")).toEqual([
      "41 'free'",
      "42 'pro'",
      "43 'free'",
    ]);
    expect(chip("Redo log")).toEqual([]);
    expect(document.querySelector(".pieces-wide .check")).toBeNull();
    await press("Run COMMIT");
    expect(document.querySelectorAll(".pieces-wide .check")).toHaveLength(1);
    expect(
      document.querySelectorAll(".pieces-wide .wire[data-lit]"),
    ).toHaveLength(6);
    expect(
      document.querySelector(".pieces-wide [data-query]")?.textContent,
    ).toBe("COMMIT");
    expect(
      document.querySelector(".pieces-wide [data-reply]")?.textContent,
    ).toBe("Query OK");
    expect(chip("Log buffer")).toEqual([]);
    expect(chip("Redo log")).toEqual(["42 'pro'"]);
    expect(chip("Data file")).toContain("42 'free'");
  });
  it("sends complete statements and waits for each reply before printing it", async () => {
    const advance = motionClock();
    const query = () =>
      document.querySelector(".pieces-wide [data-query]")!.textContent;
    const reply = () =>
      document.querySelector(".pieces-wide [data-reply]")!.textContent;
    const output = () => document.querySelector(".pieces-session")!.textContent;
    await press("Run UPDATE");
    await advance(1200);
    expect(query()).toBe("SQL");
    await advance(700);
    expect(query()).toBe("START");
    expect(output()).not.toContain("Query OK");
    for (let i = 0; i < 160 && reply() !== "1 row"; i += 1) await advance(100);
    expect(output()).not.toContain("1 row affected");
    expect(query()).toBe("UPDATE 42");
    expect(reply()).toBe("1 row");
    await advance(1800);
    expect(output()).toContain("1 row affected");
    await press("Run COMMIT");
    await advance(1800);
    expect(query()).toBe("COMMIT");
    expect(reply()).toBe("…");
    expect(chip("Redo log")).toHaveLength(0);
    await advance(8000);
    expect(reply()).toBe("Query OK");
    expect(chip("Redo log")).toEqual(["42 'pro'"]);
  });
  it("loses a change that was never committed", async () => {
    await press("Run UPDATE", "Cut the power");
    expect(chip("Page of users")).toEqual([]);
    await press("Turn it back on");
    expect(chip("Page of users")).toContain("42 'free'");
    expect(says()).toBe("There was nothing to replay.");
    expect(
      document.querySelector(".pieces-wide [data-query]")!.textContent,
    ).toContain("SELECT");
  });
  it("brings back what was committed, and only that", async () => {
    await press("Run UPDATE", "Run COMMIT", "Run UPDATE", "Cut the power");
    expect(chip("Redo log")).toEqual(["42 'pro'"]);
    await press("Turn it back on");
    expect(chip("Page of users")).toEqual([
      "41 'free'",
      "42 'pro'",
      "43 'free'",
    ]);
    expect(chip("Data file")).toContain("42 'free'");
    await press("Run UPDATE", "Run COMMIT", "Write the page");
    expect(document.querySelectorAll(".pieces-wide .check")).toHaveLength(2);
    expect(chip("Data file")).toEqual(["41 'free'", "42 'pro'", "43 'pro'"]);
  });
  it("has nothing to replay once the page is written", async () => {
    await press("Run UPDATE", "Run COMMIT", "Run UPDATE", "Run COMMIT");
    await press("Write the page", "Cut the power", "Turn it back on");
    expect(chip("Page of users")).toEqual([
      "41 'free'",
      "42 'pro'",
      "43 'pro'",
    ]);
    expect(says()).toBe("There was nothing to replay.");
    expect(
      document.querySelector(".pieces-wide [data-query]")!.textContent,
    ).toContain("SELECT");
  });
});
