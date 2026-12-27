/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Pool } from "./connection-pooling";
import {
  add,
  advance,
  empty,
  longest,
  open,
  type Kind,
} from "./connection-pooling.pool";

const send = (...kinds: Kind[]) => kinds.reduce(add, empty);
const four: Kind[] = ["scan", "scan", "scan", "scan"];

describe("a pool of four connections", () => {
  it("lends one connection to each query, and gets it back", () => {
    const busy = send("lookup", "scan");
    expect(open(busy)).toBe(2);
    expect(open(advance(busy, 5))).toBe(3);
    expect(open(advance(busy, 40))).toBe(4);
  });
  it("still serves lookups while one connection is left", () => {
    const pool = send("scan", "scan", "scan", "lookup", "lookup");
    expect(pool.waiting).toHaveLength(1);
    const later = advance(pool, 10);
    expect(later.waiting).toHaveLength(0);
    expect(open(later)).toBe(1);
  });
  it("drops a request at its deadline and never lends it a connection", () => {
    const pool = send(...four, "lookup", "lookup");
    expect(advance(pool, 14.9).waiting).toHaveLength(2);
    const later = advance(pool, 15);
    expect(later.waiting).toHaveLength(0);
    expect(later.timedOut).toBe(2);
    expect(later.missed.map(({ query, at }) => [query.n, at])).toEqual([
      [5, 15],
      [6, 15],
    ]);
    expect(open(advance(later, 25))).toBe(4);
  });
  it("serves the oldest remaining request when the scan ends", () => {
    const scans = advance(send(...four), 25);
    const atDeadline = advance(add(scans, "lookup"), 1);
    const later = advance(
      (["lookup", "scan", "lookup"] as Kind[]).reduce(add, atDeadline),
      14,
    );
    expect(later.timedOut).toBe(1);
    expect(longest(later)).toBe(14);
    expect(later.connections.map(({ work }) => work?.n)).toEqual([
      6,
      7,
      8,
      undefined,
    ]);
    expect(later.elapsed).toBe(40);
  });
  it("handles a release a fraction of a second before the limit", () => {
    const pool = advance(send(...four), 25.01);
    const next = advance(add(pool, "lookup"), 15);
    expect(next.timedOut).toBe(0);
    expect(longest(next)).toBeCloseTo(14.99);
    expect(next.connections[0]!.work?.spent).toBeCloseTo(0.01);
  });
  it("gives the same result however the time is cut up", () => {
    let pieces = send(...four, "lookup");
    for (let i = 0; i < 90; i += 1) pieces = advance(pieces, 0.5);
    expect(pieces).toEqual(advance(send(...four, "lookup"), 45));
  });
});

describe("the picture of the pool", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const texts = (what: string) =>
    [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
      (t) => t.textContent,
    );
  const press = (name: string) =>
    act(async () => {
      const buttons = [...document.querySelectorAll("button")];
      fireEvent.click(buttons.find((b) => b.textContent === name)!);
    });

  const says = () => document.querySelector(".pieces-now")!.textContent;
  const lookups = ".request[data-second] text:not([data-note])";

  it("opens with four slow queries and lookups that wait", () => {
    render(<Pool />);
    expect(texts(".name")).toContain("0 of 4 free");
    expect(texts(lookups)).toEqual(["lookup 6", "lookup 7", "lookup 8"]);
    // MySQL lists only those who have a connection.
    const processes = texts(".row");
    expect(processes).toHaveLength(4);
    for (const text of processes) expect(text).toContain("SELECT * FROM");
  });
  it("points at MySQL's list once a lookup has waited for long", async () => {
    render(<Pool />);
    expect(says()).toContain("Lookup 5 timed out after 15 seconds");
    expect(texts("[data-elapsed]")).toEqual(["00:24.0"]);
    expect(texts("[data-missed]")).toEqual(["× lookup 5"]);
    await press("Send 3 lookups");
    expect(says()).toContain("MySQL lists the scans");
    expect(texts("[data-elapsed]")).toEqual(["00:28.0"]);
    expect(texts(".row").join()).not.toContain("WHERE id");
  });
  it("shows the first four when more of them wait", async () => {
    render(<Pool />);
    await press("Send 3 lookups");
    expect(texts(lookups)).toHaveLength(4);
    expect(texts(".name")).toContain("first 4 of 6");
  });
  it("drops a slow query too if it cannot borrow a connection", async () => {
    render(<Pool />);
    await press("Send a slow query");
    for (let i = 0; i < 3; i++) await press("Send 3 lookups");
    expect(texts("[data-missed]").join(" ")).toContain("scan 9");
    expect(texts("[data-failures]")).toEqual(["Timed out · 5"]);
  });
  it("moves the next lookup into the process list as soon as it leaves the queue", async () => {
    const advanceTime = motionClock();
    render(<Pool />);
    // At 24 seconds, four scans hold the pool. The three new requests are 9, 10 and 11.
    await press("Send 3 lookups");
    await advanceTime(6400);
    expect(texts("[data-elapsed]")).toEqual(["00:39.7"]);
    const lookup = () =>
      [...document.querySelectorAll("svg.pieces-wide .request")].find(
        (r) => r.querySelector("text")?.textContent === "lookup 11",
      )!;
    const before = lookup();
    expect(before.querySelector("[data-note]")).toBeTruthy();
    expect(texts(".row").join()).not.toContain("WHERE id = 11");
    await advanceTime(200);
    expect(texts("[data-missed]")).toEqual(["× lookup 9", "× lookup 10"]);
    expect(before.isConnected).toBe(false);
    expect(lookup().querySelector("[data-note]")).toBeNull();
    expect(texts(".row").join()).toContain("WHERE id = 11");
  });
  it("moves the queue up one row without crossing another request", async () => {
    const advanceTime = motionClock();
    render(<Pool />);
    await press("Send 3 lookups");
    const waiting = () =>
      [
        ...document.querySelectorAll("svg.pieces-narrow .request [data-note]"),
      ].map((note) => {
        const row = note.parentElement!;
        const [x, y] = row
          .getAttribute("transform")!
          .slice("translate(".length, -1)
          .split(" ")
          .map(Number);
        return { name: row.querySelector("text")!.textContent, x, y: y! };
      });
    // Lookup 6 expires at 33 s. The next three slide into its place together.
    await advanceTime(3600);
    const before = waiting();
    expect(before.map((r) => r.name)).toEqual([
      "lookup 6",
      "lookup 7",
      "lookup 8",
      "lookup 9",
    ]);
    await advanceTime(300);
    const during = waiting();
    expect(during.map((r) => r.name)).toEqual([
      "lookup 7",
      "lookup 8",
      "lookup 9",
    ]);
    for (const [i, row] of during.entries()) {
      expect(row.x).toBe(before[0]!.x);
      expect(row.y).toBeGreaterThan(before[i]!.y);
      expect(row.y).toBeLessThan(before[i + 1]!.y);
      expect(row.y - during[0]!.y).toBeCloseTo(26 * i);
    }
    await advanceTime(200);
    expect(waiting().map((r) => r.y)).toEqual(before.map((r) => r.y));
    expect(texts(lookups)).toEqual([
      "lookup 7",
      "lookup 8",
      "lookup 9",
      "lookup 10",
    ]);
  });
  it("keeps the current place in the queue when motion resumes", async () => {
    const advanceTime = motionClock(true);
    render(<Pool />);
    for (let i = 0; i < 3; i++) await press("Send 3 lookups");
    expect(texts(lookups)).toEqual([
      "lookup 8",
      "lookup 9",
      "lookup 10",
      "lookup 11",
    ]);
    advanceTime.reduce(false);
    await press("Send a slow query");
    await advanceTime(100);
    expect(texts(lookups)).toEqual([
      "lookup 8",
      "lookup 9",
      "lookup 10",
      "lookup 11",
    ]);
  });
  it("keeps requests already sent when the reader turns on reduced motion", async () => {
    const advanceTime = motionClock();
    render(<Pool />);
    await press("Send 3 lookups");
    await advanceTime(400);
    advanceTime.reduce(true);
    await advanceTime(100);
    const elapsed = texts("[data-elapsed]");
    expect(texts(".name")).toContain("first 4 of 6");
    await advanceTime(2000);
    expect(texts("[data-elapsed]")).toEqual(elapsed);
  });
  it("lets some time pass with every press, without movement", async () => {
    render(<Pool />);
    for (let i = 0; i < 10; i += 1) await press("Send 3 lookups");
    expect(texts(".wire")).toHaveLength(4);
    expect(
      document.querySelectorAll("svg.pieces-wide .wire[data-kind=scan]"),
    ).toHaveLength(0);
  });
});
