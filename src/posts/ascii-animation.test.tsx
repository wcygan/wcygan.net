/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RotatingHotdog } from "~/components/RotatingHotdog";
import frames from "~/data/hotdog-frames.json";
import { motionClock } from "./test-clock";

const letters = (frame: string[]) =>
  frame.map((line) => line.replace(/<[^>]*>/g, ""));
const seen = () =>
  [...document.querySelectorAll("pre > div")].map((line) => line.textContent);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the ASCII flipbook", () => {
  it("uses the same 100 by 41 grid in all 120 frames", () => {
    expect(Object.keys(frames)).toHaveLength(120);
    for (const frame of Object.values(frames)) {
      expect(frame).toHaveLength(41);
      expect(letters(frame).every((line) => line.length === 100)).toBe(true);
    }
  });
  it("keeps the colored opening frame and a readable description with reduced motion", () => {
    const draw = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.stubGlobal("requestAnimationFrame", draw);
    render(<RotatingHotdog />);
    const picture = screen.getByRole("figure", { name: /hot dog/ });
    expect(seen()).toEqual(letters(frames.frame_000));
    expect(picture.querySelector("pre")!.getAttribute("aria-hidden")).toBe(
      "true",
    );
    for (const part of ["dog", "mustard", "bun"])
      expect(picture.querySelector("." + part)).toBeTruthy();
    expect(draw).not.toHaveBeenCalled();
  });
  it("advances through the original frames", async () => {
    const advance = motionClock();
    render(<RotatingHotdog />);
    await advance(34);
    expect(seen()).toEqual(letters(frames.frame_001));
    await advance(34);
    expect(seen()).toEqual(letters(frames.frame_002));
  });
  it("stops drawing when the hot dog leaves the screen", async () => {
    const advance = motionClock();
    let view: (visible: boolean) => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(
          callback: (entries: { isIntersecting: boolean }[]) => void,
        ) {
          view = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe() {
          view(true);
        }
        disconnect = disconnect;
      },
    );
    const { unmount } = render(<RotatingHotdog />);
    await advance(34);
    act(() => view(false));
    const before = seen();
    await advance(500);
    expect(seen()).toEqual(before);
    act(() => view(true));
    await advance(34);
    expect(seen()).not.toEqual(before);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
