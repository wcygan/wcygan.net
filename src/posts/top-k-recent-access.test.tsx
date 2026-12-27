/** @vitest-environment jsdom */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Busiest } from "./top-k-recent-access";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const drawn = (part: string) => [
  ...document.querySelectorAll(`svg.pieces-wide ${part}`),
];
const texts = () => drawn("text").map((t) => t.textContent);
const says = () => document.querySelector(".pieces-now")!.textContent;
/** The count of every key, which has to be the number of its dots in the frame. */
const counts = () =>
  Object.fromEntries(
    drawn("[data-key]").map((row) => {
      const count = Number(row.querySelector(".tally")!.textContent);
      expect(row.querySelectorAll("[data-counts]")).toHaveLength(count);
      return [row.getAttribute("data-key"), count];
    }),
  );

describe("the busiest keys of the last 24 hours", () => {
  beforeEach(() => void render(<Busiest />));
  afterEach(cleanup);

  it("changes its answer in six hours without a read", async () => {
    expect(counts()).toEqual({
      theme: 18,
      language: 12,
      timezone: 7,
      currency: 4,
      avatar: 1,
    });
    expect(texts()).toContain("theme, language, timezone");
    expect(screen.getByRole("figure").ariaLabel).toContain(
      "timezone 7, currency 4",
    );
    expect(says()).toContain("these 4 reads are too old");
    await press("Wait 6 hours");
    expect(counts()).toEqual({
      theme: 16,
      language: 11,
      timezone: 3,
      currency: 4,
      avatar: 1,
    });
    expect(texts()).toEqual(
      expect.arrayContaining([
        "Fri 21:00",
        "Sat 21:00",
        "theme, language, currency",
      ]),
    );
    expect(screen.getByRole("figure").ariaLabel).toContain(
      "currency 4, timezone 3",
    );
    expect(screen.getByRole("figure").ariaLabel).toContain(
      "theme, language, currency.",
    );
    expect(says()).toBe(
      "Nobody read a key, but timezone lost 4 reads. Now currency is third.",
    );
  });
  it("counts new reads, and puts the first name first in a tie", async () => {
    await press("Wait 6 hours");
    await press("Read timezone");
    expect(counts()).toMatchObject({ timezone: 4, currency: 4 });
    expect(texts()).toContain("theme, language, currency");
    expect(says()).toContain("Currency comes first by name.");
    await press("Read timezone");
    expect(counts()).toMatchObject({ timezone: 5, currency: 4 });
    expect(texts()).toContain("theme, language, timezone");
    expect(screen.getByRole("figure").ariaLabel).toContain(
      "timezone 5, currency 4",
    );
    expect(says()).toBe("With 5 reads, timezone is third.");
  });
  it("keeps the focus off the names when the first read moves the window", async () => {
    await press("Read timezone");
    await press("Wait 6 hours");
    // The box belongs on the result above the rows, not on the four old dots.
    expect(drawn(".spot[data-on] .focus")[0]!.getAttribute("style")).toContain(
      "y: 11px",
    );
    expect(counts()).toMatchObject({ timezone: 4, currency: 4 });
    expect(texts()).toContain("theme, language, currency");
  });
  it("has an empty answer after a day without a read, until the next one", async () => {
    for (let i = 0; i < 4; i += 1) await press("Wait 6 hours");
    expect(Object.values(counts())).toEqual([0, 0, 0, 0, 0]);
    expect(texts()).toContain("[]");
    expect(says()).toContain("the answer is empty");
    await press("Read timezone");
    expect(counts()).toMatchObject({ theme: 0, timezone: 1 });
    expect(texts()).toContain("timezone");
    expect(says()).toBe("With 1 read, timezone is first.");
  });
});
