/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Election } from "./leader-election";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (label: string) =>
  act(async () => {
    const button = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === label,
    )!;
    fireEvent.click(button);
  });
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** What is written on each node, such as `B leader 3 of 5`. */
const nodes = (which = "") =>
  [...document.querySelectorAll(`svg.pieces-wide .node${which}`)].map((node) =>
    [...node.querySelectorAll("text")].map((t) => t.textContent).join(" "),
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("an election between five nodes", () => {
  beforeEach(() => void render(<Election />));
  afterEach(cleanup);

  it("opens with the three votes for B, and D’s no to E", () => {
    expect(texts(".heading")).toEqual(["Term 3"]);
    expect(texts(".node[data-leads] .crown")).toHaveLength(1);
    expect(nodes()).toEqual([
      "A follower",
      "B leader 3 of 5",
      "C follower",
      "D follower",
      "E follower",
    ]);
    expect(texts(".column:not(.refusal)")).toEqual([
      "no vote",
      "vote B",
      "vote B",
      "vote B",
      "vote E",
    ]);
    expect(texts(".refusal")).toEqual(["no to E"]);
    expect(texts(".wire[data-off]")).toHaveLength(1);
    expect(texts(".wire[data-lit]")).toHaveLength(2);
    expect(texts(".column + .check")).toHaveLength(1);
    expect(texts(".typed")).toContain("D rejected MsgVote from E at term 3");
  });

  it("finds a new leader each time that one crashes", async () => {
    for (const [i, leader] of ["C", "D", "E", "A", "B"].entries()) {
      await press("Crash the leader");
      expect(nodes("[data-leads]")).toEqual([`${leader} leader 3 of 5`]);
      expect(texts(".heading")).toEqual([`Term ${4 + i}`]);
      const votes = texts(".column:not(.refusal)");
      // The one that crashed has not voted in this term. But it is back.
      expect(votes.filter((vote) => vote === "no vote")).toHaveLength(1);
      expect(votes.filter((vote) => vote === `vote ${leader}`)).toHaveLength(3);
      expect(nodes("[data-off]")).toEqual([]);
      expect(texts(".crown")).toHaveLength(1);
      expect(texts(".skull")).toHaveLength(0);
      expect(texts(".typed").at(-1)).toMatch(
        new RegExp(`became follower at term ${4 + i}$`),
      );
      expect(says()).toContain("voter in common");
    }
  });

  it("needs one more term if the vote is split", async () => {
    await press("Split the vote");
    expect(texts(".heading")).toEqual(["Term 5"]);
    expect(nodes("[data-leads]")).toEqual(["C leader 4 of 5"]);
    expect(
      texts(".column:not(.refusal)").filter((vote) => vote === "vote C"),
    ).toHaveLength(4);
    expect(texts(".column:not(.refusal)")).toContain("no vote");
    expect(says()).toContain("Nobody got three votes in term 4");
    await press("Split the vote");
    expect(nodes("[data-leads]")).toEqual(["D leader 4 of 5"]);
  });
});
