/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Multiply } from "./fanout";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: Element) =>
  act(async () => void fireEvent.click(control));
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("the trace of one request", () => {
  beforeEach(() => void render(<Multiply />));
  afterEach(cleanup);

  it("opens with three calls for the same user, and two reads for each", () => {
    expect(texts(".tally")).toEqual(["1", "3", "6"]);
    expect(texts(".bar text").filter((t) => t === "/users/42")).toHaveLength(3);
    expect(texts(".bar[data-hot]")).toEqual([
      "users",
      "plans",
      "users",
      "plans",
      "users",
      "plans",
    ]);
  });
  it("loses two calls and their four reads if the answer is kept", async () => {
    await press(document.querySelector("input")!);
    expect(texts(".tally")).toEqual(["1", "1", "2"]);
    expect(says()).toContain("One call and two reads are left.");
    await press(document.querySelector("button")!);
    expect(texts(".tally")).toEqual(["1", "1", "2"]);
    await press(document.querySelector("input")!);
    expect(texts(".tally")).toEqual(["1", "3", "6"]);
  });
});
