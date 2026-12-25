/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Walk } from "./remote-workspace";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: string) =>
  act(async () => void fireEvent.click(document.querySelector(control)!));
const says = () => document.querySelector(".pieces-now")!.textContent;
const rows = (hot = "") =>
  [...document.querySelectorAll(`svg.pieces-wide .row${hot} text`)].map(
    (t) => t.textContent!,
  );
/** The session has a time before each step. What the phone shows hasn't. */
const session = (hot?: string) => rows(hot).filter((t) => /^\d+:\d\d /.test(t));
const phone = (hot?: string) => rows(hot).filter((t) => !/^\d+:\d\d/.test(t));

describe("a session on a machine that stays on", () => {
  beforeEach(() => void render(<Walk />));
  afterEach(cleanup);

  it("opens with three steps that the phone wasn't there for", () => {
    expect(session("[data-hot]")).toEqual([
      "9:05  Edit sum.ts",
      "9:07  $ bun test",
      "9:08  12 pass, 0 fail",
    ]);
    expect(phone().at(-1)).toBe("Read sum.ts");
    expect(says()).toContain("the session did these three steps without it");
  });
  it("shows them on the phone once it has a signal", async () => {
    await press("input");
    expect(phone("[data-hot]")).toEqual([
      "Edit sum.ts",
      "$ bun test",
      "12 pass, 0 fail",
    ]);
    expect(says()).toBe("Everything is there. The session never stopped.");
  });
  it("can't be asked without a signal, and is asked once there is one", async () => {
    await press("button");
    expect(says()).toContain("can’t send it yet");
    expect(session().join()).not.toContain("Add one more test");
    await press("input");
    expect(session().at(-1)).toContain("13 pass, 0 fail");
    expect(phone().at(-1)).toBe("13 pass, 0 fail");
  });
  it("shows every step on a phone that stays connected", async () => {
    await press("input");
    await press("button");
    await press("button");
    expect(session().at(-1)).toContain("14 pass, 0 fail");
    expect(phone().at(-1)).toBe("14 pass, 0 fail");
    expect(rows("[data-hot]")).toEqual([]);
  });
});
