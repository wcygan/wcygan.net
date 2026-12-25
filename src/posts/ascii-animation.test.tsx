/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import frames from "~/data/hotdog-frames.json";
import { Page } from "./ascii-animation";

const page = frames.frame_071;
const lettersOf = (html: string) => html.replace(/<[^>]+>/g, "");

const says = () => document.querySelector(".pieces-now")!.textContent;
const drawing = (size: string) => document.querySelector(`svg.pieces-${size}`)!;
/** The HTML below the picture, as one line again. */
const shown = (size = "wide") =>
  [...drawing(size).querySelectorAll(".typed")]
    .map((row) => row.textContent)
    .join("");
/** The rows of the picture. */
const rows = () =>
  [...drawing("wide").querySelectorAll("[data-letters] text")].map(
    (row) => row.textContent,
  );
/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const slide = (line: number) =>
  act(
    async () =>
      void fireEvent.change(document.querySelector("[type=range]")!, {
        target: { value: line },
      }),
  );
const flip = () =>
  act(
    async () =>
      void fireEvent.click(document.querySelector("[type=checkbox]")!),
  );

describe("one page of the hot dog", () => {
  beforeEach(() => void render(<Page />));
  afterEach(cleanup);

  it("is made of every letter that the page in the file has", () => {
    expect(rows().join("")).toBe(lettersOf(page.join("")).replaceAll(" ", ""));
  });
  it("opens with the line that goes through the mustard", () => {
    expect(shown()).toBe(page[16]!.trim());
    expect(shown()).toContain('<span class="mustard">');
    expect(says()).toBe(
      "Line 17 is bun, mustard, bun and sausage. A class gives each part its color.",
    );
  });
  it("shows each line exactly as it is in the file, with room for all of it", async () => {
    for (let line = 13; line <= 31; line += 1) {
      await slide(line);
      for (const size of ["wide", "narrow"]) {
        expect(shown(size)).toBe(page[line - 1]!.trim());
        const last = [...drawing(size).querySelectorAll(".typed")].at(-1)!;
        const height = Number(drawing(size).getAttribute("height"));
        expect(Number(last.getAttribute("y"))).toBeLessThanOrEqual(height - 10);
      }
    }
    expect(says()).toBe("Line 31 is all bun.");
  });
  it("is the same letters in one color without the classes, and can have them back", async () => {
    const colors = () =>
      new Set(
        [...drawing("wide").querySelectorAll("[data-letters] tspan")].map(
          (part) => part.getAttribute("fill"),
        ),
      ).size;
    const before = rows();
    expect(colors()).toBe(3);
    await flip();
    expect(colors()).toBe(1);
    expect(rows()).toEqual(before);
    expect(shown()).toBe(lettersOf(page[16]!).trim());
    expect(says()).toContain("nine in ten letters are the same ~.");
    await flip();
    expect(colors()).toBe(3);
    expect(shown()).toBe(page[16]!.trim());
  });
  it("is right about nine in ten", () => {
    const letters = lettersOf(page.join("")).replaceAll(" ", "");
    const same = letters.length - letters.replaceAll("~", "").length;
    expect(same / letters.length).toBeCloseTo(0.91, 2);
  });
});
