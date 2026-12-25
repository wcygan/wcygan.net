/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  afterEach(cleanup);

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
    expect(says()).toContain("B can’t tell slow from crashed");
  });
  it("gives up on a slow leader if the timeout is short", async () => {
    for (const ms of [150, 200]) {
      await wait(ms);
      expect(texts()).toContain(election);
      expect(timer()).toBe(String(ms));
      expect(texts()).toContain("too late");
      expect(texts()).not.toContain("crashed");
      expect(says()).toContain("B starts an election although A is only slow.");
    }
  });
  it("waits for the late heartbeat if it is longer, and then for longer after the crash", async () => {
    await wait(250);
    expect(texts()).toContain("crashed");
    expect(says()).toContain("just long enough");
    await wait(400);
    expect(timer()).toBe("400");
    expect(texts()).not.toContain("too late");
    expect(says()).toContain("longer to notice the crash");
  });
});
