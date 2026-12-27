/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Lag } from "./replication";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (name: string) => {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name,
  );
  expect(button, name).toBeDefined();
  await act(async () => void fireEvent.click(button!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const last = () => texts("[data-result]").at(-1);

describe("a write on its way to a replica", () => {
  beforeEach(() => void render(<Lag />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it("matches each request to a result, in order, even while the log is in flight", async () => {
    await press("Apply");
    const advance = motionClock();
    await press("Write");
    await advance(500);
    expect(texts("[data-travel]")).toEqual(["t1 UPDATE"]);
    expect(texts("[data-result]")).toEqual(["…"]);
    await advance(22000);
    expect(texts("[data-result]")).toEqual([
      "Query OK",
      "pro",
      "free",
      "pro",
      "pro",
    ]);
    expect(texts("[data-op] .tick:first-child")).toEqual([
      "t1",
      "t2",
      "t3",
      "t4",
      "t5",
    ]);
  });

  it("lets a reader query the replica while the next write is waiting to apply", async () => {
    await press("Apply");
    const advance = motionClock();
    await press("Write");
    const says = () => document.querySelector(".pieces-now")!.textContent!;
    for (let i = 0; i < 110 && !says().startsWith("The relay log has"); i++)
      await advance(100);
    expect(says()).toContain("still a write behind");
    await press("Read replica");
    await advance(500);
    expect(texts("[data-travel]")).toEqual(["t3 SELECT"]);
    await advance(2000);
    expect(texts("[data-travel]")).toEqual(["t3 free"]);
    await advance(800);
    expect(last()).toBe("free");
    await advance(20000);
    // The manual read moves the scheduled read, apply and final read forward one tick.
    expect(texts("[data-op] .tick:first-child")).toEqual([
      "t2",
      "t3",
      "t4",
      "t5",
      "t6",
    ]);
    expect(texts("[data-result]")).toEqual([
      "pro",
      "free",
      "free",
      "pro",
      "pro",
    ]);
    expect(says()).toContain("Both servers now return pro");
  });

  it("starts with a write that has arrived but isn't applied", async () => {
    expect(texts(".name").filter((t) => t?.includes("behind"))).toEqual([
      "1 behind",
    ]);
    expect(texts(".check")).toHaveLength(0);
    // On the primary in both places, and on the replica only in the log.
    expect(texts(".row[data-hot] text")).toEqual([
      "42 'pro'",
      "7: 42 'pro'",
      "7: 42 'pro'",
    ]);
    await press("Read primary");
    expect(last()).toBe("pro");
    await press("Read replica");
    expect(last()).toBe("free");
  });
  it("gives the new data once the write is applied", async () => {
    await press("Apply");
    expect(texts(".name").filter((t) => t?.includes("behind"))).toEqual([]);
    expect(texts(".check")).toHaveLength(1);
    // Now it is in both tables, and the relay log is done with it.
    expect(texts(".row[data-hot] text")).toEqual([
      "42 'pro'",
      "7: 42 'pro'",
      "42 'pro'",
    ]);
    await press("Read replica");
    expect(last()).toBe("pro");
  });
  it("falls behind again with the next write", async () => {
    await press("Apply");
    await press("Write");
    expect(texts(".name").filter((t) => t?.includes("behind"))).toEqual([
      "1 behind",
    ]);
    await press("Read primary");
    expect(last()).toBe("pro");
    await press("Read replica");
    expect(last()).toBe("free");
    await press("Apply");
    await press("Read replica");
    expect(last()).toBe("pro");
  });
});
