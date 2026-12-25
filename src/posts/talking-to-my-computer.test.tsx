/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Voice } from "./talking-to-my-computer";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: string) =>
  act(async () => void fireEvent.click(document.querySelector(control)!));
const says = () => document.querySelector(".pieces-now")!.textContent;
const written = () =>
  document.querySelector("svg.pieces-wide .typed")!.textContent;

describe("a sentence that is spoken", () => {
  beforeEach(() => void render(<Voice />));
  afterEach(cleanup);

  it("opens with the whole sentence at the cursor", () => {
    expect(written()).toBe("Spoken, not typed.");
    expect(says()).toContain("Nothing appears while you speak.");
  });
  it("has only what was said before an early stop", async () => {
    await press("input");
    expect(written()).toBe("Spoken.");
    expect(says()).toBe("Only what was said before the stop is in the text.");
  });
  it("can be said again, with either end", async () => {
    await press("button");
    expect(written()).toBe("Spoken, not typed.");
    await press("input");
    await press("button");
    expect(written()).toBe("Spoken.");
    await press("input");
    expect(written()).toBe("Spoken, not typed.");
  });
});
