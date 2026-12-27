import { act } from "@testing-library/react";
import { vi } from "vitest";

/** In a control test, opt into motion and advance all visible drawings together.
 * Call vi.unstubAllGlobals after the test to restore the still view. */
export function motionClock(reduced = false) {
  let now = 0;
  let id = 0;
  const queue = new Map<number, FrameRequestCallback>();
  const media = Object.assign(new EventTarget(), { matches: reduced });
  vi.stubGlobal("matchMedia", () => media);
  const reduce = (value: boolean) =>
    act(() => {
      media.matches = value;
      media.dispatchEvent(new Event("change"));
    });
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    queue.set(++id, next);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => queue.delete(key));
  const advance = async (milliseconds: number) => {
    const until = now + milliseconds;
    while (now < until) {
      now = Math.min(now + 100, until);
      const frame = [...queue.values()];
      queue.clear();
      await act(async () => {
        for (const draw of frame) draw(now);
      });
    }
  };
  return Object.assign(advance, { reduce });
}
