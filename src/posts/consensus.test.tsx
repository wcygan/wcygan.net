/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { motionClock } from "./test-clock";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Majority } from "./consensus";
import {
  behind,
  elect,
  compare,
  holders,
  majority,
  names,
  votes,
  type Entry,
  type Machines,
  type Name,
} from "./consensus.raft";

const old: Entry[] = [1, 1, 1].map((term) => ({ value: "free", term }));
const write: Entry = { value: "pro", term: 1 };
/** The leader A just lost its power, and only some have its last write. */
const after = (who: string): Machines =>
  names.map((name) => ({
    name,
    on: name !== "A",
    log: who.includes(name) ? [...old, write] : old,
  }));
/** Every group of machines that has the leader in it. */
const groups = Array.from({ length: 16 }, (_, bits) =>
  ["A", ...[..."BCDE"].filter((_, i) => bits & (1 << i))].join(""),
);

describe("Raft", () => {
  it.each(groups.filter((who) => who.length >= majority))(
    "keeps a write that %s had, whoever leads next",
    (who) => {
      const machines = after(who);
      const on = machines.filter((machine) => machine.on);
      for (const candidate of on)
        if (votes(machines, candidate).length >= majority)
          expect(holders([candidate], 3, write)).toHaveLength(1);
      expect(elect(machines)).toBeDefined();
    },
  );
  it.each(groups.filter((who) => who.length < majority))(
    "may lose a write that only %s had",
    (who) => {
      const machines = after(who);
      const leader = elect(machines);
      expect(holders([leader], 3, write)).toHaveLength(0);
      // Whoever still has it is told to drop it.
      expect(
        behind(machines, leader)
          .map(({ name }) => name)
          .join(""),
      ).toBe(who.slice(1));
    },
  );
  it("prefers a later term to a longer log", () => {
    const later = [...old.slice(1), { value: "team", term: 2 }];
    expect(compare(later, [...old, write])).toBeGreaterThan(0);
  });
});

describe("the logs of five servers", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  /** jsdom has no `matchMedia`, so every step is there at once. */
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
  const roles = () =>
    Object.fromEntries(
      names.map((name, i) => [name as Name, texts(".role")[i]]),
    );
  /** How many have each write, from the first one on. */
  const copies = () => texts(".column[data-strong]").join(" ");
  const says = () => document.querySelector(".pieces-now")!.textContent;

  it("leaves a usable crash window on each side of the majority", async () => {
    render(<Majority />);
    const advance = motionClock();
    await press("Write a value");
    await advance(3500);
    expect(copies()).toBe("5 5 5 5 2");
    expect(texts(".event").length).toBeGreaterThan(0);
    await advance(2600);
    expect(copies()).toBe("5 5 5 5 3");
    expect(texts(".event")).toHaveLength(2);
    expect(says()).toContain("replies OK");
    await advance(2900);
    expect(copies()).toBe("5 5 5 5 5");
    expect(texts(".event")).toHaveLength(0);
    expect(says()).toContain("All five");
  });
  it("elects someone with the write, and copies it to the others", async () => {
    render(<Majority />);
    expect(roles()).toMatchObject({ A: "leader", B: "follower" });
    expect(copies()).toBe("5 5 5 3");
    expect(texts(".check")).toHaveLength(4);
    expect(texts(".wire[data-lit]")).toHaveLength(2);
    // D and E don't have the last one yet, so their places are empty.
    expect(texts(".board[data-none]")).toHaveLength(2);
    await press("Crash A");
    expect(roles()).toMatchObject({
      A: "crashed",
      B: "leader",
      E: "follower",
    });
    expect(copies()).toBe("5 5 5 5");
    expect(says()).toContain("survived");
  });
  it("lets a reader stop at two copies without racing an animation", async () => {
    render(<Majority />);
    await press("Write a value");
    expect(copies()).toBe("5 5 5 5 2");
    expect(texts(".check")).toHaveLength(4);
    await press("Crash A");
    expect(says()).toContain("won without it");
    expect(
      [...document.querySelectorAll(".pieces-session div")].map(
        (line) => line.textContent,
      ),
    ).toEqual([
      "$ etcdctl put plan team",
      "Error: context deadline exceeded",
      "$ ",
    ]);
    expect(roles().E).toBe("leader");
    await press("Restart A");
    expect(copies()).toBe("5 5 5 5");
    expect(texts(".tile")).toHaveLength(20);
  });
  it("commits the same write if the third copy arrives", async () => {
    render(<Majority />);
    await press("Write a value");
    await press("Finish write");
    expect(copies()).toBe("5 5 5 5 5");
    expect(texts(".check")).toHaveLength(5);
    await press("Crash A");
    expect(says()).toContain("Write 5 survived");
  });
  it("goes on without A, and brings it up to date when it returns", async () => {
    render(<Majority />);
    await press("Crash A");
    await press("Write a value");
    expect(copies()).toBe("5 5 5 5 4");
    await press("Restart A");
    expect(roles()).toMatchObject({ A: "follower", B: "leader" });
    expect(copies()).toBe("5 5 5 5 5");
    expect(says()).toContain("all five have the same log");
  });
});
