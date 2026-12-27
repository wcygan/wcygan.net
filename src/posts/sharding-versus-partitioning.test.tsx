/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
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
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const status = (kind: string) =>
    [...document.querySelectorAll(`svg.pieces-wide [data-range=${kind}]`)].map(
      (el) => el.getAttribute("data-status"),
    );
  it("checks the partitions in turn and sends the other query to all shards together", async () => {
    const advance = motionClock();
    await flip();
    await advance(3000);
    expect(status("part")).toEqual(["", "", ""]);
    await advance(3000);
    expect(status("part")).toEqual(["Reading", "Selected", "Selected"]);
    expect(status("shard")).toEqual(["", "", ""]);
    await advance(1600);
    expect(status("part")).toEqual(["Read", "Reading", "Selected"]);
    for (let i = 0; i < 110 && !status("shard").includes("Reading"); i++)
      await advance(100);
    expect(status("shard")).toEqual(["Reading", "Reading", "Reading"]);
    await advance(3600);
    expect(status("shard")).toEqual(["Read", "Read", "Read"]);
    await flip();
    await advance(7800);
    expect(status("part")).toEqual(["Skipped", "Read", "Skipped"]);
    expect(status("shard")).toEqual(["", "", ""]);
    await advance(8000);
    expect(status("shard")).toEqual(["Skipped", "Read", "Skipped"]);
  });

  it("reads one part of three in both designs when the query has the key", () => {
    const found = ["481 late", "481 paid"];
    expect(texts(".row[data-hot]")).toEqual([...found, ...found]);
    // Only the second partition, and only the second server.
    expect(isRead()).toEqual([false, true, false, false, true, false]);
    // To the one server, to the router, and from there to one of three.
    expect(texts(".wire[data-lit]")).toHaveLength(3);
    expect(session()).toContain("WHERE account = 481;2 rows in set");
  });
  it("reads all parts in both designs when it has not", async () => {
    await flip();
    const found = ["207 late", "481 late", "702 late"];
    expect(texts(".row[data-hot]")).toEqual([...found, ...found]);
    expect(isRead()).toEqual(Array(6).fill(true));
    expect(texts(".wire[data-lit]")).toHaveLength(5);
    expect(session()).toContain("WHERE status = 'late';3 rows in set");
    await flip();
    expect(isRead()).toEqual([false, true, false, false, true, false]);
  });
});
