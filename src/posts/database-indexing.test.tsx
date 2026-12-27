/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Search } from "./database-indexing";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (name: string) => {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name,
  );
  expect(button, name).toBeDefined();
  await act(async () => void fireEvent.click(button!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map((t) =>
    t.textContent!.replace(/\s+/g, " "),
  );
/** What the query followed: a range, an ID, or a page, which has no text. */
const followed = () => texts(".index-page[data-hot]");
const counts = () => texts(".column[data-strong]");
const session = () => document.querySelector(".pieces-session")!.textContent;

describe("a query with and without an index", () => {
  beforeEach(() => void render(<Search />));
  afterEach(cleanup);

  it("opens with both counts, and a square for every page", () => {
    expect(counts()).toEqual(["4", "17"]);
    expect(texts(".unit-page[data-hot]")).toHaveLength(4);
    expect(texts(".unit-page:not([data-hot])")).toHaveLength(17);
  });
  it("reads the whole table without an index", async () => {
    await press("Drop the index");
    expect(texts(".place")).toEqual([
      "Table, sorted by ID",
      "No index on name",
    ]);
    await press("Run the query");
    // Every page of the table, and none of them because of its ID.
    expect(texts(".index-page[data-read]")).toHaveLength(17);
    expect(texts(".entry")).toHaveLength(48);
    expect(texts(".entry[data-hot]")).toEqual(["29 Zoe Oslo"]);
    expect(texts(".check")).toHaveLength(1);
    expect(
      document.querySelector("svg.pieces-narrow .entry[data-hot]")?.textContent,
    ).toBe("29 Zoe");
    expect(counts()).toEqual(["4", "17"]);
    expect(session()).toContain("29  Zoe  Oslo");
  });
  it("goes from the index to the one page with the row", async () => {
    await press("Run the query");
    expect(followed()).toEqual(["M–Z", "28", ""]);
    for (const size of ["wide", "narrow"]) {
      const svg = document.querySelector("svg.pieces-" + size)!;
      expect(svg.querySelectorAll(".wire[data-lit]")).toHaveLength(3);
      expect(svg.querySelectorAll(".check")).toHaveLength(1);
    }
    // The index doesn't have her city, so MySQL needs the table for it.
    expect(texts(".entry[data-hot]")).toEqual(["Zoe 29", "29 Zoe Oslo"]);
    expect(counts()).toEqual(["4", "17"]);
    expect(session()).toContain("29  Zoe  Oslo");
  });
  it("keeps both results to compare, whatever happens to the index", async () => {
    await press("Drop the index");
    await press("Run the query");
    await press("Create the index");
    expect(counts()).toEqual(["4", "17"]);
    expect(texts(".place")).toEqual(["Index on name", "Table, sorted by ID"]);
    expect(texts(".index-page")).toEqual(
      expect.arrayContaining(["A–H", "I–L", "M–Z"]),
    );
    expect(followed()).toEqual([]);
  });
});
