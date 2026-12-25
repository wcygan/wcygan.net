/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Lag } from "./replication";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = async (name: string) => {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name,
  );
  expect(button, name).toBeDefined();
  await act(async () => void fireEvent.click(button!));
};
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const last = () =>
  [...document.querySelectorAll(".pieces-session > div")].at(-1)!.textContent;

describe("a write on its way to a replica", () => {
  beforeEach(() => void render(<Lag />));
  afterEach(cleanup);

  it("starts with a write that has arrived but isn't applied", async () => {
    expect(texts("[data-note]")).toEqual(["7 writes", "6 writes"]);
    // On the primary in both places, and on the replica only in the log.
    expect(texts(".row[data-hot] text")).toEqual([
      "42 'pro'",
      "7: 42 'pro'",
      "7: 42 'pro'",
    ]);
    await press("Read from the replica");
    expect(last()).toBe("free");
  });
  it("gives the new data once the write is applied", async () => {
    await press("Apply it");
    expect(texts("[data-note]")).toEqual(["7 writes", "7 writes"]);
    // Now it is in both tables, and the relay log is done with it.
    expect(texts(".row[data-hot] text")).toEqual([
      "42 'pro'",
      "7: 42 'pro'",
      "42 'pro'",
    ]);
    await press("Read from the replica");
    expect(last()).toBe("pro");
  });
  it("falls behind again with the next write", async () => {
    await press("Apply it");
    await press("Send a write");
    expect(texts("[data-note]")).toEqual(["8 writes", "7 writes"]);
    await press("Read from the replica");
    expect(last()).toBe("free");
    await press("Apply it");
    await press("Read from the replica");
    expect(last()).toBe("pro");
  });
});
