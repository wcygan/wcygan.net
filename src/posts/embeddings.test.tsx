/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Near } from "./embeddings";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const search = (text: string) =>
  act(async () => {
    const label = [...document.querySelectorAll("label")].find(
      (l) => l.textContent === text,
    )!;
    fireEvent.click(label.querySelector("input")!);
  });
const map = () => document.querySelector("svg.pieces-wide")!;
const typed = () => document.querySelector(".pieces-session")!.textContent;
const says = () => document.querySelector(".pieces-now")!.textContent;
const place = (dot: Element) =>
  ["cx", "cy"].map((axis) => Number(dot.getAttribute(axis)));

/** Each saved sentence, with its score and how far it is from the search. */
const found = () => {
  const [x, y] = place(map().querySelector(".grain")!);
  return [...map().querySelectorAll(".mark")]
    .map((dot) => {
      const [dotX, dotY] = place(dot);
      const sentence = dot.parentElement!;
      return {
        says: sentence.querySelector(".row")!.textContent,
        score: Number(sentence.querySelector(".tick")!.textContent),
        far: Math.hypot(dotX! - x!, dotY! - y!),
      };
    })
    .sort((a, b) => b.score - a.score);
};

describe("a search on a map of sentences", () => {
  beforeEach(() => void render(<Near />));
  afterEach(cleanup);

  it("opens with a purring pet beside a sleeping cat", () => {
    expect(typed()).toContain('model.encode_query("a purring pet")');
    expect(typed()).toContain("[-0.154, 0.042, 0.065, … 765 more]");
    expect(found().map((one) => `${one.score.toFixed(2)} ${one.says}`)).toEqual(
      [
        "0.47 a sleeping cat",
        "0.42 a tiny puppy",
        "0.26 a milky latte",
        "0.23 a cup of tea",
        "0.22 the morning train",
        "0.16 a bus downtown",
      ],
    );
  });
  it.each([
    ["a purring pet", "a sleeping cat"],
    ["a warm drink", "a cup of tea"],
    ["my tax return", "the morning train"],
  ])("puts %s closest to %s, on the map as well", async (text, closest) => {
    await search(text);
    const all = found();
    expect(all[0]!.says).toBe(closest);
    const label = document.querySelector("figure")!.ariaLabel;
    expect(label).toContain(text);
    expect(label).toContain(closest);
    expect(label).toContain(all[0]!.score.toFixed(2));
    expect(document.querySelectorAll(".pieces-server svg .lit")).toHaveLength(
      2,
    );
    expect(Math.min(...all.map(({ far }) => far))).toBe(all[0]!.far);
    expect(map().querySelector(".tick[data-hot]")!.textContent).toBe(
      all[0]!.score.toFixed(2),
    );
  });
  it("finds something for a tax return, but nothing close", async () => {
    await search("my tax return");
    expect(found()[0]!.score).toBe(0.17);
    expect(says()).toContain("only 0.17");
  });
  it("comes back to the first search", async () => {
    const before = document.querySelector("figure")!.innerHTML;
    await search("my tax return");
    await search("a purring pet");
    expect(document.querySelector("figure")!.innerHTML).toBe(before);
  });
});
