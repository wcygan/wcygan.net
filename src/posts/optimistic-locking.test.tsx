/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Race } from "./optimistic-locking";

const press = async (what: "button" | "input") =>
  act(async () => void fireEvent.click(document.querySelector(what)!));
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const answers = () => texts("[data-reply]");
const conditions = () => texts(".etched").filter((t) => t.startsWith("AND"));
const row = () => texts(".tile text");

describe("two steps that save the same order", () => {
  beforeEach(() => void render(<Race />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const copies = () => texts("[data-snapshot] text");
  it("reads the newer row only after a rejected write, then retries against that version", async () => {
    const advance = motionClock();
    await press("button");
    expect(copies()).toEqual(["…", "…"]);
    await advance(3600);
    expect(copies()).toEqual(["Read v7", "Read v7"]);
    expect(texts("[data-reread]")).toEqual([]);
    for (let i = 0; i < 160 && !answers().includes("0 rows"); i += 1)
      await advance(100);
    expect(answers()).toEqual(["1 row", "0 rows"]);
    expect(copies()).toEqual(["Read v7", "Read v7"]);
    expect(row().at(-1)).toBe("8");
    await advance(5000);
    expect(texts("[data-reread]")).toEqual(["Read version 8"]);
    expect(copies()).toEqual(["Read v7", "Read v8"]);
    await advance(9000);
    expect(row()).toEqual(["R-981", "active", "9"]);
  });
  it("keeps the failed attempt visible beside the successful retry", () => {
    expect(row()).toEqual(["R-981", "active", "9"]);
    expect(conditions()).toEqual([
      "AND version = 7",
      "AND version = 7",
      "AND version = 8",
    ]);
    expect(answers()).toEqual(["1 row", "0 rows", "1 row"]);
    expect(texts(".check")).toHaveLength(2);
    expect(texts(".role").filter((t) => t === "Read version 7")).toHaveLength(
      2,
    );
  });
  it("starts with the same two readers on each run", async () => {
    for (let i = 0; i < 2; i++) {
      await press("button");
      expect(answers()).toEqual(["1 row", "0 rows", "1 row"]);
      expect(row()).toEqual(["R-981", "active", "9"]);
      expect(texts(".event")).toHaveLength(0);
    }
  });
  it("loses the receipt without the check, despite both writes succeeding", async () => {
    await press("input");
    expect(row()).toEqual(["NULL", "active", "9"]);
    expect(conditions()).toEqual([]);
    expect(copies()).toEqual(["Read v7", "Read v7"]);
    expect(texts("[data-reread]")).toEqual([]);
    expect(answers()).toEqual(["1 row", "1 row"]);
    expect(document.querySelector(".pieces-now")!.textContent).toContain(
      "The receipt is gone",
    );
    await press("input");
    expect(row()).toEqual(["R-981", "active", "9"]);
    expect(answers()).toContain("0 rows");
  });
});
