/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Multiply } from "./fanout";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (control: Element) =>
  act(async () => void fireEvent.click(control));
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
const says = () => document.querySelector(".pieces-now")!.textContent;

describe("the trace of one request", () => {
  beforeEach(() => void render(<Multiply />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it("keeps the highlight at the growing edge of the first call", async () => {
    let frame: FrameRequestCallback;
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
      frame = f;
      return 1;
    });
    await press(document.querySelector("button")!);
    const seen: number[] = [];
    for (let t = 0; t <= 5000; t += 100) {
      await act(async () => frame(t));
      const svg = document.querySelector("svg.pieces-narrow")!;
      const call = svg.querySelectorAll(".bar rect")[1];
      const outline = svg.querySelector<SVGRectElement>(
        ".spot[data-on] .focus",
      );
      if (!call || !outline) continue;
      const width = Number(call.getAttribute("width"));
      // The red outline leaves five units on each side of the span.
      expect(parseFloat(outline.style.width)).toBeCloseTo(width + 10);
      seen.push(width);
    }
    expect(seen.length).toBeGreaterThan(5);
    expect(seen.at(-1)).toBeGreaterThan(seen[0]!);
  });

  it("sends requests and returns results on the same clock as the spans", async () => {
    const advance = motionClock();
    const svg = document.querySelector("svg.pieces-wide")!;
    await press(document.querySelector("button")!);
    const saw = new Set<string>();
    for (let i = 0; i < 210; i++) {
      await advance(100);
      const [calls, users, plans] = texts("[data-count]").map((t) =>
        parseInt(t!, 10),
      );
      expect(texts(".tally")).toEqual([
        "1",
        String(calls),
        String(users! + plans!),
      ]);
      expect(texts(".bar[data-hot]")).toHaveLength(users! + plans!);
      for (const node of svg.querySelectorAll("[data-topology] .event")) {
        const table =
          node.closest("[data-table]")?.getAttribute("data-table") ?? "profile";
        saw.add(
          table + (node.hasAttribute("data-second") ? " reply" : " request"),
        );
      }
    }
    expect(saw).toEqual(
      new Set([
        "profile request",
        "profile reply",
        "users request",
        "users reply",
        "plans request",
        "plans reply",
      ]),
    );
    expect(texts("[data-count]")).toEqual(["3 calls", "3 reads", "3 reads"]);
    await press(document.querySelector("input")!);
    for (let t = 0; t < 10000; t += 100) {
      await advance(100);
      const [calls, users, plans] = texts("[data-count]").map((t) =>
        parseInt(t!, 10),
      );
      expect(texts(".tally")).toEqual([
        "1",
        String(calls),
        String(users! + plans!),
      ]);
      expect(Math.max(calls!, users!, plans!)).toBeLessThanOrEqual(1);
    }
    expect(texts("[data-count]")).toEqual(["1 call", "1 read", "1 read"]);
  });
  it("opens with three calls for the same user, and two reads for each", () => {
    expect(texts(".tally")).toEqual(["1", "3", "6"]);
    expect(texts(".bar text").filter((t) => t === "/users/42")).toHaveLength(3);
    expect(document.querySelector("figure")?.ariaLabel).toContain("six reads");
    expect(texts(".bar[data-hot]")).toEqual([
      "users",
      "plans",
      "users",
      "plans",
      "users",
      "plans",
    ]);
  });
  it("loses two calls and their four reads if the answer is kept", async () => {
    await press(document.querySelector("input")!);
    expect(texts(".tally")).toEqual(["1", "1", "2"]);
    expect(document.querySelector("figure")?.ariaLabel).toContain(
      "once and reuses",
    );
    expect(says()).toContain("One call and two reads are left.");
    expect(texts("[data-count]")).toEqual(["1 call", "1 read", "1 read"]);
    await press(document.querySelector("button")!);
    expect(texts(".tally")).toEqual(["1", "1", "2"]);
    expect(document.querySelector("figure")?.ariaLabel).toContain(
      "once and reuses",
    );
    await press(document.querySelector("input")!);
    expect(texts(".tally")).toEqual(["1", "3", "6"]);
  });
});
