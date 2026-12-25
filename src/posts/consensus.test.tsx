/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Majority } from "./consensus";
import {
  behind,
  candidates,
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
const winner = (machines: Machines) =>
  candidates(machines).find((c) => votes(machines, c).length >= majority)!;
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
      expect(winner(machines)).toBeDefined();
    },
  );
  it.each(groups.filter((who) => who.length < majority))(
    "may lose a write that only %s had",
    (who) => {
      const machines = after(who);
      const leader = winner(machines);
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

describe("the rack", () => {
  afterEach(cleanup);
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
      texts(".role").map((role, i) => [names[i] as Name, role]),
    );

  it("elects someone with the write, and copies it to the others", async () => {
    render(<Majority />);
    expect(texts(".reading")).toEqual(["write 4: 3 of 5"]);
    await press("Cut A’s power");
    expect(roles()).toMatchObject({ A: "off", B: "leader", E: "follower" });
    expect(texts(".reading")).toEqual(["write 4: 5 of 5"]);
    expect(document.querySelector(".pieces-now")!.textContent).toContain(
      "survived",
    );
  });
  it("goes on without A, and brings it up to date when it returns", async () => {
    render(<Majority />);
    await press("Cut A’s power");
    await press("Write a value");
    expect(texts(".reading")).toEqual(["write 5: 4 of 5"]);
    await press("Turn A back on");
    expect(roles()).toMatchObject({ A: "follower", B: "leader" });
    expect(texts(".reading")).toEqual(["write 5: 5 of 5"]);
  });
});
