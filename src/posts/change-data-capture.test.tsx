/** @vitest-environment jsdom */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { motionClock } from "./test-clock";
import { Pipeline } from "./change-data-capture";

const all = (what: string) => [
  ...document.querySelectorAll<SVGElement>(`svg.pieces-wide ${what}`),
];
const texts = (what: string) => all(what).map((el) => el.textContent!);
const offsets = () =>
  all("[data-reader]").map((el) => Number(el.dataset.offset));
const say = () => document.querySelector(".pieces-now")!.textContent;
const down = () => !!all("[data-reader=search][data-down]").length;
function live(reduced = false) {
  const advance = motionClock(reduced);
  let view: (ratio: number) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        callback: (entries: { intersectionRatio: number }[]) => void,
      ) {
        view = (intersectionRatio) => callback([{ intersectionRatio }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  let hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  render(<Pipeline />);
  const visible = (ratio: number) => act(() => view(ratio));
  visible(1);
  return {
    advance,
    visible,
    hide: (value: boolean) =>
      act(() => {
        hidden = value;
        document.dispatchEvent(new Event("visibilitychange"));
      }),
  };
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe("one stream and two readers", () => {
  it("shows the subscription at every destination without motion or controls", () => {
    render(<Pipeline />);
    expect(
      document.querySelector("button, input, .pieces-controls"),
    ).toBeNull();
    expect(
      document.querySelector(".pieces-now")?.getAttribute("aria-live"),
    ).toBe("off");
    expect(offsets()).toEqual([5, 5]);
    expect(texts(".row[data-hot] text").toSorted()).toEqual([
      "0/16E9058 42 'pro'",
      "42 'pro'",
      "42 'pro'",
      "42 'pro'",
      "5  id=42  plan=pro",
    ]);
    expect(all(".event")).toHaveLength(0);
  });
  it("forks the same event at Kafka's opening", () => {
    render(<Pipeline />);
    const opening = all("[data-kind=queue] .opening")[0]!;
    const [x, y, half] = /^M([\d.]+) ([\d.]+)a[\d.]+ ([\d.]+)/
      .exec(opening.getAttribute("d")!)!
      .slice(1)
      .map(Number);
    for (const line of all(".wire").slice(-2))
      expect(line.getAttribute("d")).toMatch(
        new RegExp(`^M${x} ${y! + half!}`),
      );
  });
  it("writes to Postgres first, then Kafka, then both readers", async () => {
    const { advance } = live();
    await advance(1500);
    expect(offsets()).toEqual([4, 4]);
    expect(texts(".row text")).not.toContain("42 'pro'");
    await advance(1600);
    expect(texts(".row text")).toContain("42 'pro'");
    expect(texts(".row text")).not.toContain("5  id=42  plan=pro");
    await advance(1200);
    expect(texts(".row text")).toContain("5  id=42  plan=pro");
    expect(all(".event")).toHaveLength(2);
    expect(offsets()).toEqual([4, 4]);
    await advance(1000);
    expect(offsets()).toEqual([5, 5]);
  });
  it("keeps writing while search is down and replays each missed event in order", async () => {
    const { advance } = live();
    await advance(14200);
    expect(down()).toBe(true);
    expect(offsets()).toEqual([7, 7]);
    expect(all(".wire[data-off]")).toHaveLength(1);
    await advance(4900);
    expect(offsets()).toEqual([9, 7]);
    expect(say()).toContain("starting at 8");
    const arrivals = new Set<number>();
    for (let i = 0; i < 80; i++) {
      await advance(100);
      const [cache, search] = offsets();
      expect(search!).toBeLessThanOrEqual(cache!);
      arrivals.add(search!);
    }
    expect(down()).toBe(false);
    expect([...arrivals]).toEqual([7, 8, 9, 10, 11, 12]);
    expect(offsets()).toEqual([12, 12]);
  });
  it("starts and stops on a preference change without losing its offsets", async () => {
    const { advance } = live(true);
    await advance(15000);
    expect(offsets()).toEqual([5, 5]);
    advance.reduce(false);
    await advance(14200);
    expect(offsets()).toEqual([7, 7]);
    advance.reduce(true);
    await advance(17000);
    expect(offsets()).toEqual([5, 5]);
    expect(all(".event")).toHaveLength(0);
    advance.reduce(false);
    await advance(4900);
    expect(offsets()).toEqual([9, 7]);
  });
  it("continues beyond the first set of changes and pauses out of sight", async () => {
    const { advance, visible, hide } = live();
    await advance(35100);
    const before = offsets();
    expect(before[0]).toBeGreaterThan(14);
    visible(0.3);
    await advance(5000);
    expect(offsets()).toEqual(before);
    visible(0.8);
    hide(true);
    await advance(5000);
    expect(offsets()).toEqual(before);
    hide(false);
    await advance(6000);
    expect(offsets()[0]).toBeGreaterThan(before[0]!);
  });
});
