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
/** What the five have stored, such as `term 3 vote B`. */
const stored = () => {
  const tiles = texts(".tile text");
  return [0, 1, 2, 3, 4].map((i) => `${tiles[2 * i]} ${tiles[2 * i + 1]}`);
};
const count = () => texts(".reading").join(" ");
const log = () =>
  [...document.querySelectorAll(".pieces-session div")].map(
    (line) => line.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("an election between five nodes", () => {
  beforeEach(() => void render(<Election />));
  afterEach(cleanup);

  it("opens with the three votes for B, and D’s no to E", () => {
    expect(stored()).toEqual([
      "term 3 no vote",
      "term 3 vote B",
      "term 3 vote B",
      "term 3 vote B",
      "term 3 vote E",
    ]);
    expect(count()).toBe("votes B 3 E 1");
    expect(log()).toContain("D rejected MsgVote from E at term 3");
    expect(texts(".role")).toEqual([
      "follower",
      "leader",
      "follower",
      "follower",
      "follower",
    ]);
  });

  it("finds a new leader each time that one crashes", async () => {
    for (const [i, leader] of ["C", "D", "E", "A", "B"].entries()) {
      await press("Crash the leader");
      expect(texts(".role[data-leads]")).toEqual(["leader"]);
      expect(texts(".role").indexOf("leader")).toBe("ABCDE".indexOf(leader));
      const votes = stored();
      // Nobody is behind, and the one that crashed has not voted in this term.
      expect(votes.every((one) => one.startsWith(`term ${4 + i} `))).toBe(true);
      expect(votes.filter((one) => one.endsWith("no vote"))).toHaveLength(1);
      expect(
        votes.filter((one) => one.endsWith(`vote ${leader}`)),
      ).toHaveLength(3);
      expect(says()).toContain("Each node votes once per term");
    }
  });

  it("needs one more term if the vote is split", async () => {
    await press("Split the vote");
    expect(count()).toBe("votes C 4");
    expect(stored().filter((one) => one === "term 5 vote C")).toHaveLength(4);
    expect(stored()).toContain("term 5 no vote");
    expect(says()).toContain("Nobody got three votes in term 4");
    await press("Split the vote");
    expect(count()).toBe("votes D 4");
  });
});
