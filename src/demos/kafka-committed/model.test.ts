import { describe, expect, it } from "vitest";
import {
  atRisk,
  committed,
  CRASH,
  CRASH_POSITION,
  END,
  LANES,
  laneReadout,
  PHASES,
  position,
  RECORDS,
  repeated,
  RESTART,
  SCHEDULES,
  skipped,
  START,
  STOPS,
} from "./model";

const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => from + i);

describe("Committed offsets model", () => {
  it("processes the same records at the same times until the crash", () => {
    const before = (lane: (typeof LANES)[number]) =>
      SCHEDULES[lane].processings.filter((p) => p.end <= CRASH + 1e-9);
    expect(before("after")).toEqual(before("before"));
    expect(before("after").map((p) => p.offset)).toEqual(
      range(0, CRASH_POSITION),
    );
  });

  it("commits after a batch is processed, or as soon as it is fetched", () => {
    expect(committed("after", START + 0.01)).toBe(0);
    expect(committed("before", START + 0.01)).toBe(4);
    expect(committed("after", CRASH)).toBe(4);
    expect(committed("before", CRASH)).toBe(8);
  });

  it("restarts every consumer from its committed offset", () => {
    for (const lane of LANES) {
      expect(SCHEDULES[lane].resume).toBe(committed(lane, CRASH));
      const resumed = SCHEDULES[lane].processings.find(
        (p) => p.start >= RESTART,
      );
      expect(resumed?.offset).toBe(SCHEDULES[lane].resume);
    }
  });

  it("replays exactly the records processed after the last commit", () => {
    const saved = committed("after", CRASH);
    expect(repeated("after")).toEqual(range(saved, CRASH_POSITION));
    expect(skipped("after")).toEqual([]);
  });

  it("skips exactly the records committed before they were processed", () => {
    const saved = committed("before", CRASH);
    expect(skipped("before")).toEqual(range(CRASH_POSITION, saved));
    expect(repeated("before")).toEqual([]);
  });

  it("counts the crash's cost as the records at risk when it happened", () => {
    expect(atRisk("after", CRASH)).toBe(repeated("after").length);
    expect(atRisk("before", CRASH)).toBe(skipped("before").length);
  });

  it("never moves a position past the log or backward outside a restart", () => {
    for (const lane of LANES) {
      let previous = position(lane, 0);
      for (let t = 0; t <= END; t += 0.01) {
        const at = position(lane, t);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThanOrEqual(RECORDS);
        if (t < RESTART || t > RESTART + 1) {
          expect(at).toBeGreaterThanOrEqual(previous - 1e-9);
        }
        previous = at;
      }
    }
  });

  it("ends with both consumers finished and the cost recorded", () => {
    const after = laneReadout("after", END);
    const before = laneReadout("before", END);
    expect(after).toMatchObject({ position: 10, committed: 10, twice: 2 });
    expect(after.skipped).toBe(0);
    expect(before).toMatchObject({ position: 10, committed: 10, skipped: 2 });
    expect(before.twice).toBe(0);
    expect(PHASES.at(-1)?.caption).toContain("2 records processed twice");
    expect(PHASES.at(-1)?.caption).toContain("2 records never processed");
  });

  it("steps through every phase and stops at the end", () => {
    expect(STOPS).toEqual(PHASES.slice(1).map((phase) => phase.start));
    expect(STOPS.at(-1)).toBe(END);
    for (let i = 1; i < STOPS.length; i++) {
      expect(STOPS[i]).toBeGreaterThan(STOPS[i - 1]);
    }
  });
});
