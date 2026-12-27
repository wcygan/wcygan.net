/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { at, payment } from "./payment";
import { TwoPhases } from "./distributed-transactions";

const press = async (what: "button" | "input") =>
  act(async () => void fireEvent.click(document.querySelector(what)!));
const all = (q: string) => [
  ...document.querySelectorAll(`svg.pieces-wide ${q}`),
];
const texts = (q: string) => all(q).map((t) => t.textContent);
const states = () => texts("[data-state]");
const balances = () => texts(".tile text");
const says = () => document.querySelector(".pieces-now")!.textContent;
const commands = () => texts("[data-command]");
const stopped = () => {
  expect(texts("[data-server]")).toEqual(["stopped"]);
  expect(states()).toEqual(["PREPARED", "COMMITTED"]);
  expect(all("[data-bank=A] [data-lock]")).toHaveLength(1);
  expect(all("[data-bank=B] [data-lock]")).toHaveLength(0);
  expect(balances()).toEqual(["$800", "$350"]);
  expect(texts("[data-next]")).toEqual(["Waiting for A"]);
  expect(commands().filter((c) => c === "Query OK")).toHaveLength(1);
  expect(commands().filter((c) => c === "XA COMMIT")).toHaveLength(1);
  expect(texts(".bar text")).toContain("Log · COMMIT");
  expect(all("[data-history=B] .check")).toHaveLength(1);
  expect(all("[data-history=A] .check")).toHaveLength(0);
  expect(says()).toContain("has to wait");
  expect(document.querySelector("button")!.textContent).toBe("Restart");
};
const paid = () => {
  expect(states()).toEqual(["COMMITTED", "COMMITTED"]);
  expect(all("[data-lock]")).toHaveLength(0);
  expect(balances()).toEqual(["$730", "$350"]);
  expect(texts("[data-next]")).toEqual(["Paid"]);
  expect(commands().filter((c) => c === "XA COMMIT")).toHaveLength(2);
  expect(all("[data-history] .check")).toHaveLength(2);
  expect(document.querySelector("button")!.textContent).toBe("Move $50");
};
describe("one transfer and a second payment that needs the same row", () => {
  beforeEach(() => void render(<TwoPhases />));
  afterEach(cleanup);
  it("starts with only the credit committed and the debit prepared", stopped);
  it("recovers the decision and releases A before a single $20 payment", async () => {
    await press("button");
    paid();
    expect(texts("[data-server]")).toEqual(["restarted"]);
    expect(commands()).toEqual(["XA COMMIT", "XA COMMIT"]);
    expect(says()).toContain("released the lock");
    expect(document.querySelector("input")!.checked).toBe(false);
  });
  it("can run without stopping and compare the two outcomes repeatedly", async () => {
    for (let i = 0; i < 2; i++) {
      await press("input");
      paid();
      await press("button");
      paid();
      expect(texts("[data-server]")).toEqual(["running"]);
      expect(commands()).toEqual(["XA COMMIT", "XA COMMIT"]);
      expect(says()).toContain("without waiting");
      await press("input");
      stopped();
    }
  });
});
it("holds each row from UPDATE through receipt of COMMIT, including the outage", () => {
  const read = (ms: number) =>
    payment({ ms, interrupted: true, resumed: ms > at.stop });
  for (const bank of ["A", "B"] as const) {
    const end = bank === "A" ? at.recover : at.commit;
    expect(read(at.update - 1).part(bank).locked).toBe(false);
    expect(read(at.update).part(bank).status).toBe("ACTIVE");
    expect(read(at.prepare).part(bank).status).toBe("PREPARED");
    expect(read(at.yes - 1).part(bank).message?.text).toBe("Query OK");
    expect(read(at.log).recorded).toBe(true);
    expect(read(at.log - 1).recorded).toBe(false);
    for (const ms of [at.update, at.prepare, at.yes, at.log, end - 1])
      expect(read(ms).part(bank).locked).toBe(true);
    expect(read(end - 1).part(bank).message?.text).toBe("XA COMMIT");
    expect(read(end).part(bank).locked).toBe(false);
    expect(read(end).part(bank).committed).toBe(true);
  }
  expect(read(at.stop).waiting).toBe(true);
  expect(read(at.recover).part("A").balance).toBe(750);
  expect(read(at.next).part("A").balance).toBe(730);
});
