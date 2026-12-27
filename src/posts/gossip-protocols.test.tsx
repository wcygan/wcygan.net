/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { timeline, spread, crash as crashTime } from "./gossip";
import { Gossip } from "./gossip-protocols";

/** jsdom has no `matchMedia`, so nothing moves and every change is there at once. */
const press = (what: Element) => act(async () => void fireEvent.click(what));
const add = () => document.querySelector("button")!;
const crash = () => document.querySelector("input")!;
const texts = (what: string) =>
  [...document.querySelectorAll(`svg.pieces-wide ${what}`)].map(
    (t) => t.textContent,
  );
/** What each node says below its name, such as when it heard the news. */
const heard = (): Record<string, string> =>
  Object.fromEntries(
    [...document.querySelectorAll("svg.pieces-wide [data-peer]")].map((node) =>
      [...node.querySelectorAll("text")].map((t) => t.textContent),
    ),
  );
const arrows = () => texts(".wire[data-lit]");
const says = () => document.querySelector(".pieces-now")!.textContent;

it.each([true, false])(
  "keeps only the first exchange that informs each node (crash %s)",
  (crashes) => {
    const known = new Set<number>([8]);
    for (const { at, from, to } of spread(crashes)) {
      expect(known.has(from)).toBe(true);
      expect(known.has(to)).toBe(false);
      if (crashes && at >= crashTime) expect([from, to]).not.toContain(1);
      known.add(to);
    }
    expect(known.size).toBe(8);
    const { hops, seconds, duration } = timeline(crashes);
    let latest = 0;
    const arrivals = new Map<number, number>([[8, 0]]);
    for (const hop of hops) {
      expect(hop.start).toBeGreaterThanOrEqual(arrivals.get(hop.from)!);
      expect(hop.start - latest).toBeLessThan(180);
      expect(hop.arrive).toBeGreaterThan(hop.start);
      expect(seconds(hop.arrive)).toBeCloseTo(hop.at);
      arrivals.set(hop.to, hop.arrive);
      latest = hop.arrive;
    }
    expect(seconds(duration)).toBe(3);
    expect(duration).toBeLessThan(15000);
  },
);
describe("eight nodes that gossip", () => {
  beforeEach(() => void render(<Gossip />));
  afterEach(cleanup);

  it("opens with all eight in the know after two seconds", () => {
    const { "10.0.0.8": first, ...others } = heard();
    expect(first).toBe("new");
    expect(Object.keys(others)).toHaveLength(7);
    for (const time of Object.values(others))
      expect(Number.parseFloat(time)).toBeLessThanOrEqual(2);
    expect(texts(".tile[data-read]")).toHaveLength(8);
    expect(texts(".aside")).toEqual(["8 of 8"]);
    // Nobody hears it twice, so seven arrows are enough.
    expect(arrows()).toHaveLength(7);
    expect(says()).toContain("All eight nodes know");
  });

  it("reaches the other seven when 10.0.0.1 crashes", async () => {
    const before = heard();
    await press(crash());
    expect(texts("[data-peer]:has(.system[data-down])")).toEqual([
      "10.0.0.1crashed",
    ]);
    expect(texts(".aside")).toEqual(["7 of 8"]);
    expect(arrows()).toHaveLength(7);
    expect(says()).toContain("All seven running nodes know");
    // 10.0.0.3 now has to hear it from another node, which takes longer.
    const after = heard();
    expect(Number.parseFloat(after["10.0.0.3"]!)).toBeGreaterThan(
      Number.parseFloat(before["10.0.0.3"]!),
    );
  });

  it("ends each arrow just outside the cylinder, even on the rounded lid", async () => {
    for (const crashed of [false, true]) {
      if (crashed) await press(crash());
      for (const svg of document.querySelectorAll("svg:has([data-peer])")) {
        const wires = svg.querySelectorAll(".wire[data-lit]");
        spread(crashed).forEach(({ to }, i) => {
          const node = svg.querySelector(`[data-peer="10.0.0.${to}"]`)!;
          const name = node.querySelector("text")!;
          const cx = Number(name.getAttribute("x"));
          const cy = Number(name.getAttribute("y")) + 2;
          const d = wires[i]!.getAttribute("d")!;
          const [, tip] = d.slice(d.lastIndexOf("M")).split("L");
          const [x, y] = tip!.split(" ").map(Number);
          const dx = Math.abs(x! - cx),
            dy = Math.abs(y! - cy);
          const gap =
            dy < 22 ? dx - 35 : dy - 22 - 6 * Math.sqrt(1 - (dx / 35) ** 2);
          expect(gap).toBeCloseTo(2.5, 1);
        });
      }
    }
  });
  it("works again and again", async () => {
    await press(add());
    await press(add());
    expect(texts(".aside")).toEqual(["8 of 8"]);
    await press(crash());
    await press(add());
    expect(texts(".aside")).toEqual(["7 of 8"]);
    await press(crash());
    expect(texts(".aside")).toEqual(["8 of 8"]);
    expect(texts("[data-peer]:has(.system[data-down])")).toEqual([]);
  });
});
