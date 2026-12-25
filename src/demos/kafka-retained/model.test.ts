import { describe, expect, it } from "vitest";
import {
  CAPACITY,
  END,
  FINAL,
  flight,
  GROUPS,
  landed,
  logEnd,
  position,
  reading,
  RESET_GLIDE,
  RESET_START,
  RESTART,
  SAVED,
  stateAt,
  STOPPED_AT,
  STOPS,
} from "./model";

const TICK = 1 / 120;
const times = (from: number, to: number) =>
  Array.from({ length: Math.ceil((to - from) / TICK) + 1 }, (_, i) =>
    Math.min(to, from + i * TICK),
  );
const ALL = times(0, END);

describe("Consumer positions on one clock", () => {
  it("never lets a group read past the log end", () => {
    for (const t of ALL) {
      for (const group of GROUPS) {
        expect(position(group, t)).toBeGreaterThanOrEqual(0);
        expect(position(group, t)).toBeLessThanOrEqual(logEnd(t) + 1e-9);
      }
    }
  });

  it("only grows the log: reading and resetting remove no records", () => {
    let previous = landed(0);
    for (const t of ALL) {
      expect(landed(t)).toBeGreaterThanOrEqual(previous);
      previous = landed(t);
    }
    expect(landed(END)).toBe(CAPACITY);
  });

  it("moves only Analytics backward, and only during its reset", () => {
    for (const group of GROUPS) {
      let previous = position(group, 0);
      for (const t of ALL) {
        const p = position(group, t);
        if (p < previous - 1e-9) {
          expect(group).toBe("analytics");
          expect(t).toBeGreaterThan(RESET_START);
          // Sampled one tick late: the drop happened between samples.
          expect(t).toBeLessThanOrEqual(RESET_START + RESET_GLIDE + TICK);
        }
        previous = p;
      }
    }
  });

  it("holds Analytics' saved offset while it is stopped, then resumes there", () => {
    for (const t of times(STOPPED_AT, RESTART)) {
      expect(position("analytics", t)).toBeCloseTo(SAVED, 9);
    }
    expect(position("analytics", RESTART + 0.2)).toBeGreaterThan(SAVED);
  });

  it("reads concurrently with the producer's appends", () => {
    const busy = ALL.filter((t) => {
      const appending = Array.from({ length: CAPACITY }, (_, o) =>
        flight(o, t),
      ).some((s) => s > 0 && s < 1);
      const readers = GROUPS.filter((g) => reading(g, t)).length;
      return appending && readers >= 2;
    });
    expect(busy.length).toBeGreaterThan(120);
  });

  it("never idles for more than 0.6 s before the end", () => {
    let idle = 0;
    for (const t of times(0, END - 1e-3)) {
      const moving =
        GROUPS.some(
          (g) => Math.abs(position(g, t + 1e-3) - position(g, t)) > 1e-9,
        ) ||
        Array.from({ length: CAPACITY }, (_, o) => flight(o, t)).some(
          (s) => s > 0 && s < 1,
        );
      idle = moving ? 0 : idle + TICK;
      expect(idle).toBeLessThanOrEqual(0.6);
    }
    expect(END).toBeLessThan(14);
  });

  it("ends settled on one log and three distinct positions", () => {
    expect(FINAL).toEqual({
      logEnd: 10,
      positions: { shipping: 10, fraud: 9, analytics: 4 },
    });
    for (const group of GROUPS) expect(reading(group, END)).toBe(false);
    expect(STOPS.at(-1)).toBe(END);
  });

  it("reports whole records in the table", () => {
    for (const t of ALL) {
      const state = stateAt(t);
      expect(state.logEnd).toBe(landed(t));
      for (const group of GROUPS) {
        expect(Number.isInteger(state.positions[group])).toBe(true);
        expect(
          Math.abs(state.positions[group] - position(group, t)),
        ).toBeLessThan(1);
      }
    }
  });
});
