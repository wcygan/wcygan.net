/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ToolCall } from "./llm-tool-calling";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (answer: string) =>
  act(async () => {
    const label = [...document.querySelectorAll("label")].find(
      (l) => l.textContent === answer,
    )!;
    fireEvent.click(label.querySelector("input")!);
  });
const texts = (kind: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${kind}`)].map((text) =>
    text.textContent!.replace(/\s+/g, " ").trim(),
  );
/** What the model gets and writes. What your code does for itself is a `.tick`. */
const rows = () => texts(".row");
const says = () => document.querySelector(".pieces-now")!.textContent;
const names = [
  "DemoReplayButton.tsx",
  "NPlusOneQueryDemos.tsx",
  "TableOfContents.tsx",
];

describe("a model that asks for a folder", () => {
  beforeEach(() => void render(<ToolCall />));
  afterEach(cleanup);

  it("asks in JSON, and your code reads the folder", () => {
    const [request] = texts(".row[data-hot]");
    expect(JSON.parse(request!)).toEqual({
      name: "list_directory",
      arguments: { path: "src/components" },
    });
    expect(texts(".tick")).toContain('fs::read_dir("src/components")');
    expect(document.querySelector("svg.pieces-wide .check")).not.toBeNull();
    expect(rows()).toEqual(expect.arrayContaining(names));
    expect(says()).toContain("Your code read the folder");
  });
  it("shows the real files of the example", () => {
    const files = Object.keys(
      import.meta.glob("/tests/fixtures/llm-tool-calling/src/components/*"),
    ).map((path) => path.split("/").at(-1));
    expect(files.sort()).toEqual(names);
  });
  it("gives the model only the refusal if your code says no", async () => {
    await press("says no");
    const text = texts("text").join("\n");
    expect(text).toContain("Blocked by user");
    expect(document.querySelector("figure")!.ariaLabel).toContain(
      "only the refusal",
    );
    expect(document.querySelector(".check")).toBeNull();
    expect(text).not.toContain("read_dir");
    for (const name of names) expect(text).not.toContain(name);
    expect(says()).toContain("never saw a file name");
  });
  it("comes back to yes", async () => {
    const before = document.querySelector("figure")!.innerHTML;
    await press("says no");
    await press("says yes");
    expect(document.querySelector("figure")!.innerHTML).toBe(before);
  });
});
