/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Regions } from "./multi-region-data";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const choose = (label: string) =>
  act(async () => {
    const option = [...document.querySelectorAll("label")].find(
      ({ textContent }) => textContent === label,
    )!;
    fireEvent.click(option.querySelector("input")!);
  });
const texts = (what: string, within: ParentNode) =>
  [...within.querySelectorAll(what)].map((t) => t.textContent);
const drawing = () => document.querySelector("svg.pieces-wide")!;
/** What a region says about itself, and which version it has. */
const region = (name: string) => {
  const group = [...drawing().querySelectorAll("g")].find(
    (g) => g.querySelector(":scope > .name")?.textContent === name,
  )!;
  const row = group.querySelector<SVGGElement>(".row")!;
  return {
    note: texts(":scope > .name", group)[1],
    version: row.textContent,
    read: "hot" in row.dataset,
  };
};
/** What Seattle and New York asked, and what they got. */
const sessions = () => texts(".typed", drawing());
/** Every part of the way of a request. The ones to old data are blue. */
const ways = () => ({
  all: drawing().querySelectorAll("path.lit").length,
  old: drawing().querySelectorAll("path.lit[data-second]").length,
});
const says = () => document.querySelector(".pieces-now")!.textContent;
const everything = () => [sessions(), ways(), says(), drawing().innerHTML];

describe("three regions and two people", () => {
  beforeEach(() => void render(<Regions />));
  afterEach(cleanup);

  it("opens with both of them at home, on the same version", () => {
    expect(sessions()).toEqual([
      "GET /accounts/42",
      "version 19",
      "PUT /accounts/42",
      "version 19",
    ]);
    expect(region("Virginia")).toEqual({
      note: "home",
      version: "version 19",
      read: true,
    });
    expect(region("Oregon")).toEqual({
      note: "1 behind",
      version: "version 18",
      read: false,
    });
    // Seattle goes through Oregon, and New York straight to Virginia.
    expect(ways()).toEqual({ all: 3, old: 0 });
    expect(says()).toContain("the home of account 42");
  });

  it("gives Seattle old data from the nearest region", async () => {
    await choose("Nearest region");
    expect(sessions()[1]).toBe("version 18");
    expect(sessions()[3]).toBe("version 19");
    expect(region("Oregon").read).toBe(true);
    expect(region("Virginia")).toMatchObject({ note: undefined, read: true });
    expect(ways()).toEqual({ all: 2, old: 1 });
    expect(says()).toContain("Seattle misses New York’s change");
  });

  it("moves both of them to Texas when Virginia is down", async () => {
    await choose("Virginia is down");
    expect(sessions().filter((_, i) => i % 2)).toEqual([
      "version 19",
      "version 19",
    ]);
    expect(region("Virginia")).toMatchObject({ note: "down", read: false });
    expect(region("Texas")).toMatchObject({ note: "home", read: true });
    expect(region("Oregon").read).toBe(false);
    expect(ways()).toEqual({ all: 3, old: 0 });
    expect(says()).toContain("Oregon is one version behind");
  });

  it("can go back and forth", async () => {
    const before = everything();
    for (const label of ["Virginia is down", "Nearest region", "Home region"])
      await choose(label);
    expect(everything()).toEqual(before);
    await choose("Virginia is down");
    expect(region("Texas").note).toBe("home");
  });
});
