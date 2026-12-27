/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Timeout } from "./failure-detectors";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const wait = (ms: number) =>
  act(async () => {
    const slider = document.querySelector("input")!;
    fireEvent.change(slider, { target: { value: String(ms) } });
  });
const texts = () =>
  [...document.querySelectorAll("svg.pieces-wide text")].map(
    (t) => t.textContent,
  );
const timer = () =>
  document.querySelector("svg.pieces-wide .tally")!.textContent;
const says = () => document.querySelector(".pieces-now")!.textContent;
const election = "heartbeat timeout reached, starting election";

describe("the timer of a follower", () => {
  beforeEach(() => void render(<Timeout />));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("moves the clock even during a heartbeat, then shows the crash and timeout", async () => {
    const advance = motionClock();
    await act(
      async () => void fireEvent.click(document.querySelector("button")!),
    );
    await advance(1200);
    expect(document.querySelector(".event")).toBeTruthy();
    const x = () =>
      document.querySelector(".pieces-wide .playhead")!.getAttribute("d");
    const start = x();
    await advance(400);
    expect(x()).not.toEqual(start);
    expect(document.querySelector(".event")).toBeTruthy();
    await advance(400);
    expect(Number(timer())).toBeLessThan(8);
    await advance(8000);
    expect(document.querySelector(".skull")).toBeTruthy();
    expect(texts()).toContain("Follower B");
    await advance(5000);
    expect(texts()).toContain("Candidate B");
    await wait(200);
    expect(document.querySelector(".skull")).toBeNull();
    await advance(7800);
    expect(texts()).toContain("too late");
    expect(timer()).toBe("200");
  });
  it("finishes at the selected timeout if motion is reduced during a heartbeat", async () => {
    const advance = motionClock();
    await wait(200);
    await advance(1200);
    expect(document.querySelector(".event")).toBeTruthy();
    advance.reduce(true);
    await advance(100);
    expect(document.querySelector(".event")).toBeNull();
    expect(timer()).toBe("200");
    expect(says()).toContain("20 ms later");
    expect(document.querySelector("[aria-busy]")).toBeNull();
  });
  it("opens with a slow leader that was in time, and a crash that wasn't", () => {
    expect(texts()).toEqual(
      expect.arrayContaining([
        election,
        "300",
        "ms since the last heartbeat",
        "timeout 300 ms",
        "slow",
        "crashed",
      ]),
    );
    expect(says()).toContain("300 ms after A’s last heartbeat");
  });
  it("runs the chosen timeout and distinguishes a delay from a crash at all six settings", async () => {
    for (const limit of [150, 200, 250, 300, 350, 400]) {
      await wait(limit);
      const expected = texts();
      await act(
        async () => void fireEvent.click(document.querySelector("button")!),
      );
      expect(texts()).toEqual(expected);
      expect(timer()).toBe(String(limit));
      expect(texts()).toContain("Candidate B");
      expect(texts()).toContain(limit < 220 ? "too late" : "crashed");
      expect(
        document.querySelector("input")!.getAttribute("aria-valuetext"),
      ).toBe(limit + " ms");
      expect(document.querySelectorAll(".event").length).toBe(0);
    }
  });
  it("gives up on a slow leader if the timeout is short", async () => {
    for (const ms of [150, 200]) {
      await wait(ms);
      expect(texts()).toContain(election);
      expect(timer()).toBe(String(ms));
      expect(texts()).toContain("too late");
      expect(texts()).not.toContain("crashed");
      expect(says()).toContain("B starts an election after");
    }
  });
  it("waits for the late heartbeat if it is longer, and then for longer after the crash", async () => {
    await wait(250);
    expect(texts()).toContain("crashed");
    expect(says()).toContain("250 ms after");
    await wait(400);
    expect(timer()).toBe("400");
    expect(texts()).not.toContain("too late");
    expect(says()).toContain("400 ms after");
  });
});
