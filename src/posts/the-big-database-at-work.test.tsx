/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Depth, HitRate, Regions } from "./the-big-database-at-work";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (label: string) =>
  act(async () => {
    const controls = [...document.querySelectorAll("button, label")];
    fireEvent.click(controls.find((c) => c.textContent === label)!);
  });
const all = (what: string) => [
  ...document.querySelectorAll(`svg.pieces-wide ${what}`),
];
const texts = (what: string) => all(what).map((t) => t.textContent);
const says = () => document.querySelector(".pieces-now")!.textContent;

afterEach(cleanup);

describe("the three regions", () => {
  it("copies a row that any region writes to all nine servers", async () => {
    render(<Regions />);
    expect(texts(".tile[data-read]")).toEqual(Array(9).fill("row 42"));
    for (const [region, row] of [
      ["B", "row 43"],
      ["C", "row 44"],
      ["A", "row 45"],
    ] as const) {
      await press(region);
      expect(texts(".tile[data-read]")).toEqual(Array(9).fill(row));
    }
    expect(texts(".role").filter((role) => role === "primary")).toHaveLength(3);
  });
});

describe("one server, to scale", () => {
  it("has one square of cache for 152 squares of data", async () => {
    render(<HitRate />);
    // 14.8 TiB is 151.6 times 100 GiB, so the cache is less than 1% of it.
    expect(all(".tile")).toHaveLength(152 + 1);
    const answers = () => texts(".tally").map(Number);
    expect(answers()).toEqual([987, 13]);
    expect(all(".tile[data-read]")).toHaveLength(13 + 1);
    await press("Read 1,000 pages");
    expect(answers()).toEqual([987, 13]);
    expect(says()).toContain("98.7%");
  });
});

describe("one lookup", () => {
  it("reads four pages, and only an old row needs the drive", async () => {
    render(<Depth />);
    expect(all(".tile[data-read]")).toHaveLength(4);
    expect(says()).toContain("one from the drive");
    await press("This week");
    expect(all(".tile[data-read]")).toHaveLength(4);
    expect(says()).toContain("none from the drive");
    await press("Last year");
    expect(says()).toContain("about ten times as long");
  });
});
