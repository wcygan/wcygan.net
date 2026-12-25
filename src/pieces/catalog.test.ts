import { describe, expect, it } from "vitest";
import { pictures } from "./catalog";
import { cases, checkLayout, checkLines } from "./testing";

checkLayout(cases);
checkLines(cases);

describe("words for people who cannot see the picture", () => {
  it.each(Object.entries(pictures))("describes %s", (_, { label }) => {
    expect(label.length).toBeGreaterThan(30);
    expect(label).toMatch(/\.$/);
  });
});
