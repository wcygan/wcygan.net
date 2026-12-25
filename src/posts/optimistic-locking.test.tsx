/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Race } from "./optimistic-locking";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (what: "button" | "input") => {
  const control = document.querySelector(what);
  await act(async () => void fireEvent.click(control!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;
const asked = () => texts(".typed").filter((t) => t!.startsWith("WHERE"));

describe("two steps that save the same order", () => {
  beforeEach(() => void render(<Race />));
  afterEach(cleanup);

  it("opens with a save that changed nothing, because it came too late", () => {
    expect(texts(".tile text")).toEqual(["42", "R-981", "NULL", "8"]);
    expect(texts(".typed[data-answer]")).toEqual([
      "Query OK, 1 row affected",
      "Query OK, 0 rows affected",
    ]);
    expect(says()).toContain("asks for version 7 changes no row");
  });
  it("keeps both changes, because the second step reads the order again", async () => {
    for (let run = 0; run < 2; run += 1) {
      await press("button");
      expect(texts(".tile text")).toEqual(["42", "R-981", "active", "9"]);
      expect(asked()).toEqual([
        "WHERE id = 42 AND version = 7;",
        "WHERE id = 42 AND version = 8;",
      ]);
    }
  });
  it("loses the receipt without the check, and nobody is told", async () => {
    await press("input");
    expect(texts(".tile text")).toEqual(["42", "NULL", "active", "9"]);
    expect(asked()).toEqual(["WHERE id = 42;", "WHERE id = 42;"]);
    expect(texts(".typed[data-answer]")).toEqual([
      "Query OK, 1 row affected",
      "Query OK, 1 row affected",
    ]);
    expect(says()).toContain("The receipt is gone");
    await press("input");
    expect(texts(".tile text")).toEqual(["42", "R-981", "active", "9"]);
  });
});
