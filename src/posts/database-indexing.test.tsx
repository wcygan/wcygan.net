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
const session = () => document.querySelector(".pieces-session")!.textContent;

describe("a query with and without an index", () => {
  beforeEach(() => void render(<Search />));
  afterEach(cleanup);

  it("has a table that isn't sorted by name", async () => {
    await press("Drop the index");
    expect(texts(".tile text")).toHaveLength(16);
    await press("Run the query");
    // Every page is read, and the row it found stays in memory.
    expect(texts(".tile[data-read] text")).toHaveLength(16);
    expect(texts(".row[data-hot] text")).toEqual(["29 Zoe Oslo"]);
    expect(texts(".total")).toEqual(["16 pages", "2 pages"]);
    expect(session()).toContain("29  Zoe  Oslo");
  });
  it("goes from the index to the one page with the row", async () => {
    await press("Run the query");
    expect(texts(".tile[data-read] text")).toEqual(["28–30", "M–Z"]);
    // The index doesn't have her city, so MySQL needs the table for it.
    expect(texts(".row[data-hot] text")).toEqual(["Zoe 29", "29 Zoe Oslo"]);
    expect(texts(".total")).toEqual(["16 pages", "2 pages"]);
    expect(session()).toContain("29  Zoe  Oslo");
  });
  it("keeps both results to compare, whatever happens to the index", async () => {
    await press("Drop the index");
    await press("Run the query");
    await press("Create the index");
    expect(texts(".total")).toEqual(["16 pages", "2 pages"]);
    expect(texts(".tile text").slice(16)).toEqual(["A–H", "I–L", "M–Z"]);
    expect(texts(".tile[data-read] text")).toEqual([]);
  });
});
