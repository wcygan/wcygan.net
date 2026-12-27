/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TwoClaims } from "./ticket-claiming";
const press = async (what: "button" | "input") =>
  act(async () => void fireEvent.click(document.querySelector(what)!));
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const answers = () => texts("[data-reply]");

describe("two servers that claim the same ticket", () => {
  beforeEach(() => void render(<TwoClaims />));
  afterEach(cleanup);
  it("opens with both clients told that they have it", () => {
    expect(texts(".role").filter((t) => t === "Read NULL")).toHaveLength(2);
    expect(texts(".tile text")).toEqual(["client-17"]);
    expect(answers()).toEqual(["1 row · true", "1 row · true"]);
    expect(texts(".check")).toHaveLength(2);
  });
  it("leaves it to the last one that writes, every time", async () => {
    for (let i = 0; i < 2; i++) {
      await press("button");
      expect(texts(".tile text")).toEqual(["client-17"]);
      expect(answers()).toEqual(["1 row · true", "1 row · true"]);
    }
  });
  it("gives it to only the first writer when the update checks the owner", async () => {
    await press("input");
    expect(texts(".tile text")).toEqual(["client-42"]);
    expect(texts(".role")).not.toContain("Read NULL");
    expect(texts(".etched").filter((t) => t === "owner IS NULL")).toHaveLength(
      2,
    );
    expect(answers()).toEqual(["1 row · true", "0 rows · false"]);
    expect(texts(".check")).toHaveLength(1);
    await press("input");
    expect(answers()).toEqual(["1 row · true", "1 row · true"]);
  });
});
