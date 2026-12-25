/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Split } from "./sharding-versus-partitioning";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const flip = () =>
  act(async () => void fireEvent.click(document.querySelector("input")!));
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** Which of the three partitions, and which of the three servers, are read. */
const isRead = () => {
  const rows = [...document.querySelectorAll("svg.pieces-wide .row")];
  return [0, 3, 6, 9, 12, 15].map((n) => !rows[n]!.hasAttribute("data-dim"));
};
const session = () => document.querySelector(".pieces-session")!.textContent;

describe("one server with partitions, and three with shards", () => {
  beforeEach(() => void render(<Split />));
  afterEach(cleanup);

  it("reads one part of three in both designs when the query has the key", () => {
    const found = ["481 late", "481 paid"];
    expect(texts(".row[data-hot]")).toEqual([...found, ...found]);
    // Only the second partition, and only the second server.
    expect(isRead()).toEqual([false, true, false, false, true, false]);
    expect(texts(".tile[data-read]")).toEqual(["optimizer", "router"]);
    expect(session()).toContain("WHERE account = 481;2 rows in set");
  });
  it("reads all parts in both designs when it has not", async () => {
    await flip();
    const found = ["207 late", "481 late", "702 late"];
    expect(texts(".row[data-hot]")).toEqual([...found, ...found]);
    expect(isRead()).toEqual(Array(6).fill(true));
    expect(session()).toContain("WHERE status = 'late';3 rows in set");
    await flip();
    expect(isRead()).toEqual([false, true, false, false, true, false]);
  });
});
