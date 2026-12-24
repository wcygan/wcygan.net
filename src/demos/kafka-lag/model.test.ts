import { describe, expect, it } from "vitest";
import {
  CAPACITY,
  END,
  INITIAL,
  lag,
  landed,
  logEnd,
  PEAK,
  PHASES,
  phaseAt,
  position,
  STOPS,
  TOTAL,
  written,
} from "./model";

const samples = (from: number, to: number, step = 1 / 120) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) =>
    Math.min(to, from + i * step),
  );

describe("Consumer lag model", () => {
  it("defines lag as log end minus the consumer's position", () => {
    for (const t of samples(0, END, 0.05)) {
      expect(lag(t)).toBeCloseTo(logEnd(t) - position(t), 9);
      expect(position(t)).toBeLessThanOrEqual(logEnd(t) + 1e-9);
    }
  });

  it("never reads faster than the consumer's capacity", () => {
    const step = 0.01;
    for (const t of samples(0, END - step, step)) {
      expect(position(t + step) - position(t)).toBeLessThanOrEqual(
        CAPACITY * step + 1e-6,
      );
    }
  });

  it("grows lag only while writes outpace reads, then drains to 0", () => {
    const [steady, burst, drain] = PHASES;
    // Steady: the consumer keeps up; lag never reaches one record.
    for (const t of samples(steady.start, steady.end, 0.05)) {
      expect(lag(t)).toBeLessThan(1);
    }
    // Burst: 4/s in, 2/s out, so the backlog rises by about 2 each second.
    expect(lag(burst.end - 0.01) - lag(burst.start)).toBeGreaterThan(5);
    for (let t = burst.start + 1; t < burst.end; t += 1) {
      expect(lag(t)).toBeGreaterThan(lag(t - 1));
    }
    // Drain: 1/s in, 2/s out, so each second ends lower than the last.
    for (let t = drain.start + 1; t <= drain.end; t += 1) {
      expect(lag(t)).toBeLessThan(lag(t - 1));
    }
    expect(PEAK.at).toBeGreaterThanOrEqual(burst.start);
    expect(PEAK.at).toBeLessThanOrEqual(burst.end + 0.1);
    expect(Math.round(PEAK.lag)).toBe(6);
  });

  it("ends with every record written and read", () => {
    expect(TOTAL).toBe(24);
    expect(landed(END)).toBe(TOTAL);
    expect(logEnd(END)).toBeCloseTo(TOTAL, 9);
    expect(position(END)).toBeCloseTo(TOTAL, 9);
    expect(lag(END)).toBeCloseTo(0, 9);
    expect(written(0)).toBe(INITIAL);
  });

  it("steps through each phase to the end", () => {
    expect(STOPS).toEqual([...PHASES.slice(1).map((p) => p.start), END]);
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(END)).toBe(PHASES.length - 1);
    PHASES.forEach((phase, i) => expect(phaseAt(phase.start)).toBe(i));
  });

  it("states the summary the curves produce", () => {
    expect(PHASES.at(-1)?.caption).toContain(
      `peaked at ${Math.round(PEAK.lag)} records`,
    );
  });
});
