/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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
  it("makes everyone wait for a scan once scans hold all of them", () => {
    const pool = send(...four, "lookup", "lookup");
    expect(advance(pool, 39).waiting).toHaveLength(2);
    const later = advance(pool, 41);
    expect(later.waiting).toHaveLength(0);
    expect(longest(later)).toBe(40);
  });
  it("serves whoever came first", () => {
    const pool = advance(send(...four, "lookup", "scan", "lookup"), 40);
    expect(pool.connections.map(({ work }) => work?.n)).toEqual([
      5,
      6,
      7,
      undefined,
    ]);
  });
  it("gives the same result however the time is cut up", () => {
    let pieces = send(...four, "lookup");
    for (let i = 0; i < 90; i += 1) pieces = advance(pieces, 0.5);
    expect(pieces).toEqual(advance(send(...four, "lookup"), 45));
  });
});

describe("the picture of the pool", () => {
  afterEach(cleanup);
  const texts = (what: string) =>
    [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
      (t) => t.textContent,
    );
  const press = (name: string) =>
    act(async () => {
      const buttons = [...document.querySelectorAll("button")];
      fireEvent.click(buttons.find((b) => b.textContent === name)!);
    });

  it("opens with four slow queries and lookups that wait", () => {
    render(<Pool />);
    expect(texts("[data-note]")).toEqual(["0 of 4 connections free"]);
    expect(texts(".tile[data-second] text")).toEqual(["5", "6", "7"]);
    expect(
      document
        .querySelector(".pieces-session")!
        .textContent.match(/SELECT \* FROM orders/g),
    ).toHaveLength(4);
  });
  it("points at MySQL's list once a lookup has waited for long", async () => {
    render(<Pool />);
    const session = () => document.querySelector(".pieces-session")!;
    expect(session().hasAttribute("data-focus")).toBe(false);
    await press("Send 3 lookups");
    expect(session().hasAttribute("data-focus")).toBe(true);
    expect(session().textContent).not.toContain("WHERE id");
  });
  it("lets some time pass with every press, without movement", async () => {
    render(<Pool />);
    await press("Send 3 lookups");
    expect(texts(".tile[data-second] text")).toHaveLength(6);
    for (let i = 0; i < 9; i += 1) await press("Send 3 lookups");
    expect(texts(".wire")).toHaveLength(4);
    expect(
      document.querySelectorAll("svg.pieces-wide .wire[data-kind=scan]"),
    ).toHaveLength(0);
  });
});
