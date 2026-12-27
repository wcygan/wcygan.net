/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { duration, readCounts } from "./page-reads";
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
    const rows = () => texts(".tile[data-read] text");
    expect(rows()).toEqual(Array(9).fill("row 42"));
    for (const [region, row] of [
      ["B", "row 43"],
      ["C", "row 44"],
      ["A", "row 45"],
    ] as const) {
      await press(region);
      expect(rows()).toEqual(Array(9).fill(row));
      // It came to each of them along one way, and every region has it.
      expect(all(".wire[data-lit]")).toHaveLength(9);
      expect(all(".check")).toHaveLength(3);
    }
    const names = texts(".system text");
    expect(names.filter((name) => name === "primary")).toHaveLength(3);
    expect(names.filter((name) => name === "replica")).toHaveLength(6);
  });
});

describe("1,000 page reads on one server", () => {
  it("puts exactly 987 cache hits and 13 disk reads in the grid", async () => {
    render(<HitRate />);
    const answers = () => texts(".tally").map(Number);
    expect(answers()).toEqual([987, 13]);
    expect(texts(".aside")).toContain("1,000 / 1,000");
    for (const [mark, count] of [
      ["hits", 987],
      ["misses", 13],
    ] as const) {
      const d = all(`path[data-${mark}]`)[0]!.getAttribute("d")!;
      expect(d.match(/M/g)).toHaveLength(count);
    }
    expect(all(".wire[data-lit]")).toHaveLength(6);
    await press("Read 1,000 pages");
    expect(answers()).toEqual([987, 13]);
    expect(says()).toContain("98.7%");
  });
  it("counts hits only at the cache and misses only on reaching disk", () => {
    expect(readCounts(0)).toMatchObject({ checked: 0, hits: 0, disk: 0 });
    expect(readCounts(325).events("query")).toHaveLength(1);
    expect(readCounts(1300)).toMatchObject({ hits: 20, disk: 0 });
    expect(readCounts(3000)).toMatchObject({ checked: 40, hits: 39, disk: 0 });
    const totals = readCounts(duration);
    expect(totals).toMatchObject({ hits: 987, disk: 13, checked: 1000 });
    for (let t = 0; t <= duration; t += 83) {
      const { checked, hits, disk } = readCounts(t);
      expect(hits + disk).toBeLessThanOrEqual(checked);
      expect(checked - hits - disk).toBeLessThanOrEqual(1);
    }
  });
});

describe("one lookup", () => {
  it("reads four pages, and only an old row needs the drive", async () => {
    render(<Depth />);
    expect(all(".tile[data-read]")).toHaveLength(4);
    expect(says()).toContain("one from disk");
    expect(all(".wire[data-lit]")).toHaveLength(3);
    const sources = () => texts("[data-source]");
    expect(sources()).toEqual(["Memory", "Memory", "Memory", "Disk"]);
    expect(texts(".tile[data-read] text")).toEqual([
      "Root",
      "Branch",
      "Branch",
      "Leaf",
    ]);
    expect(texts(".tick")).toContain("1 from disk");
    await press("This week");
    expect(all(".tile[data-read]")).toHaveLength(4);
    expect(says()).toContain("none from disk");
    expect(all(".wire[data-lit]")).toHaveLength(3);
    expect(sources()).toEqual(["Memory", "Memory", "Memory", "Memory"]);
    expect(texts(".tick")).toContain("0 from disk");
    expect(document.querySelector("figure")?.ariaLabel).toContain("This week");
    await press("Last year");
    expect(says()).toContain("about ten times as long");
    expect(sources()).toEqual(["Memory", "Memory", "Memory", "Disk"]);
    expect(all(".wire[data-lit][data-second]")).toHaveLength(1);
    expect(document.querySelector("figure")?.ariaLabel).toContain("Last year");
  });
});
