import { codeToHtml } from "shiki";
import { describe, expect, it } from "vitest";
import { followLines, linesIn } from "./code";

describe("the lines a post points at", () => {
  it.each([
    ["{3}", [3]],
    ["{2,4-6}", [2, 4, 5, 6]],
    ['title="buckets.sql" {1, 3}', [1, 3]],
    ["", []],
    ["{}", []],
    ["{a}", []],
    ["{-}", []],
    ["{5-2}", []],
  ])("reads %s", (meta, lines) => {
    expect([...linesIn(meta)]).toEqual(lines);
  });

  it("marks only those lines", async () => {
    const html = await codeToHtml("one\ntwo\nthree", {
      lang: "text",
      theme: "nord",
      meta: { __raw: "{2}" },
      transformers: [followLines()],
    });
    const lines = html.match(/<span class="line"[^>]*>/g)!;
    expect(lines.map((line) => line.includes("data-follow"))).toEqual([
      false,
      true,
      false,
    ]);
  });
});
