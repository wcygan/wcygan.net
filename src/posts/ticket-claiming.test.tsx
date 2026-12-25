/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TwoClaims } from "./ticket-claiming";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (what: "button" | "input") => {
  const control = document.querySelector(what);
  await act(async () => void fireEvent.click(control!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const owners = () =>
  texts(".bar text").filter((t) => t === "NULL" || t!.startsWith("client"));
const told = () => texts(".title[data-code]");
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("two servers that claim the same ticket", () => {
  beforeEach(() => void render(<TwoClaims />));
  afterEach(cleanup);

  it("opens with both clients told that they have it", () => {
    expect(owners()).toEqual(["NULL", "client-42", "client-17"]);
    expect(told()).toEqual(["true", "true"]);
    expect(says()).toContain("both clients were told true");
  });
  it("leaves it to the last one that writes, every time", async () => {
    for (let run = 0; run < 2; run += 1) {
      await press("button");
      expect(owners().at(-1)).toBe("client-17");
      expect(told()).toEqual(["true", "true"]);
      expect(says()).toContain("only client\u201117 has the ticket");
    }
  });
  it("gives it to one of them when the look is part of the write", async () => {
    await press("input");
    expect(owners()).toEqual(["NULL", "client-42"]);
    expect(told()).toEqual(["true", "false"]);
    expect(texts(".typed").filter((t) => t!.startsWith("UPDATE"))).toEqual([
      "UPDATE tickets SET owner = 'client-42' WHERE id = 7 AND owner IS NULL;",
      "UPDATE tickets SET owner = 'client-17' WHERE id = 7 AND owner IS NULL;",
    ]);
    expect(texts(".typed[data-answer]")).toEqual([
      "Query OK, 1 row affected",
      "Query OK, 0 rows affected",
    ]);
    await press("input");
    expect(told()).toEqual(["true", "true"]);
  });
});
