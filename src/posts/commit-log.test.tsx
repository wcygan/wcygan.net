/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  afterEach(cleanup);

  it("puts the change in the log before it is in the data file", async () => {
    await press("Run UPDATE");
    expect(chip("Page of users")).toContain("42 'pro'");
    expect(chip("Redo log")).toEqual([]);
    await press("Run COMMIT");
    expect(chip("Log buffer")).toEqual([]);
    expect(chip("Redo log")).toEqual(["42 'pro'"]);
    expect(chip("Data file")).toContain("42 'free'");
  });
  it("loses a change that was never committed", async () => {
    await press("Run UPDATE", "Cut the power");
    expect(chip("Page of users")).toEqual([]);
    await press("Turn it back on");
    expect(chip("Page of users")).toContain("42 'free'");
    expect(says()).toBe("There was nothing to replay.");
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
  });
});
