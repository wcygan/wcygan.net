/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Walk } from "./remote-workspace";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: string) =>
  act(async () => void fireEvent.click(document.querySelector(control)!));
const all = (what: string) => [
  ...document.querySelectorAll(`svg.pieces-wide ${what}`),
];
const says = () => document.querySelector(".pieces-now")!.textContent;
const rows = (hot = "") =>
  all(`.row${hot} text`).map((t) => t.textContent!.replace(/\s+/g, " ").trim());
/** The session has a time before each step. What the phone shows hasn't. */
const session = (hot?: string) => rows(hot).filter((t) => /^\d+:\d\d /.test(t));
const phone = (hot?: string) => rows(hot).filter((t) => !/^\d+:\d\d/.test(t));

describe("a session on a machine that stays on", () => {
  beforeEach(() => void render(<Walk />));
  afterEach(cleanup);

  it("opens with three steps that the phone wasn't there for", () => {
    expect(session("[data-hot]")).toEqual([
      "9:04 Edit sum.ts",
      "9:06 $ bun test",
      "9:07 12 pass, 0 fail",
    ]);
    expect(phone().at(-1)).toBe("Read sum.ts");
    // Nothing goes between them now, in either direction.
    expect(all(".wire[data-off]")).toHaveLength(2);
    expect(all(".check")).toHaveLength(1);
    expect(says()).toContain("the session did these three steps without it");
  });
  it("shows them on the phone once it has a signal", async () => {
    await press("input");
    expect(phone("[data-hot]")).toEqual([
      "Edit sum.ts",
      "$ bun test",
      "12 pass, 0 fail",
    ]);
    expect(all(".wire[data-off]")).toHaveLength(0);
    expect(all(".check")).toHaveLength(2);
    expect(says()).toBe("Everything is there. The session never stopped.");
  });
  it("can't be asked without a signal, and is asked once there is one", async () => {
    await press("button");
    expect(phone().slice(-2)).toEqual(["> Add one more", "test"]);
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
    // The newest one is orange on both.
    expect(session("[data-hot]")).toEqual([
      expect.stringContaining("14 pass, 0 fail"),
    ]);
    expect(phone("[data-hot]")).toEqual(["14 pass, 0 fail"]);
    expect(says()).toContain("The work is on the Mac mini");
  });
  it("waits when there is nothing to do and no signal", async () => {
    await press("input");
    await press("input");
    expect(says()).toContain("The session waits on the Mac mini");
    await press("input");
    expect(says()).toBe("The phone connects again.");
  });
});
