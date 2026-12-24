import { describe, expect, it } from "vitest";
import {
  CAUGHT_UP,
  END,
  FINAL,
  GROUPS,
  landed,
  logEnd,
  MEMBER_CAPACITY,
  MEMBERS,
  ownerOf,
  PARTITIONS,
  PEAK,
  PHASES,
  phaseAt,
  position,
  readRate,
  RECORDS,
  STOPS,
  summary,
  WRITES_END,
} from "./model";

const samples = (from: number, to: number, step = 1 / 120) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) =>
    Math.min(to, from + i * step),
  );

describe("Consumer groups model", () => {
  it("has a two-member group and a three-member group", () => {
    expect(MEMBERS.shipping).toHaveLength(2);
    expect(MEMBERS.analytics).toHaveLength(3);
  });

  it("gives every partition exactly one owner in each group", () => {
    for (const group of GROUPS) {
      for (const p of PARTITIONS) {
        const owners = MEMBERS[group].filter((m) => m.partitions.includes(p));
        expect(owners).toHaveLength(1);
        expect(ownerOf(group, p)).toBe(owners[0]);
      }
    }
  });

  it("keeps each member's partitions adjacent so one box can cover them", () => {
    for (const group of GROUPS) {
      for (const { partitions } of MEMBERS[group]) {
        expect(partitions.at(-1)! - partitions[0]).toBe(partitions.length - 1);
      }
    }
  });

  it("never lets a group read past the log end", () => {
    for (const t of samples(0, END, 0.01)) {
      for (const group of GROUPS) {
        for (const p of PARTITIONS) {
          expect(position(group, p, t)).toBeLessThanOrEqual(
            logEnd(p, t) + 1e-9,
          );
        }
      }
    }
  });

  it("never reads faster than the owner's share of its capacity", () => {
    for (const group of GROUPS) {
      for (const p of PARTITIONS) {
        const rate = readRate(group, p);
        let previous = position(group, p, 0);
        for (const t of samples(0.05, END, 0.05)) {
          const now = position(group, p, t);
          expect(now - previous).toBeLessThanOrEqual(rate * 0.05 + 1e-6);
          expect(now).toBeGreaterThanOrEqual(previous - 1e-9);
          previous = now;
        }
      }
    }
    expect(readRate("shipping", 0)).toBe(MEMBER_CAPACITY / 2);
    expect(readRate("analytics", 0)).toBe(MEMBER_CAPACITY);
  });

  it("reads while the producer is still writing", () => {
    const midway = WRITES_END / 2;
    for (const group of GROUPS) {
      for (const p of PARTITIONS) {
        expect(position(group, p, midway)).toBeGreaterThan(1);
        expect(landed(p, midway)).toBeLessThan(RECORDS);
      }
    }
  });

  it("lets the member with two partitions fall behind while the others keep pace", () => {
    expect(PEAK.shipping).toBeGreaterThanOrEqual(3);
    expect(PEAK.analytics).toBeLessThanOrEqual(1);
    const t = WRITES_END;
    expect(position("shipping", 0, t)).toBeLessThan(
      position("analytics", 0, t) - 2,
    );
    expect(position("shipping", 2, t)).toBeCloseTo(
      position("analytics", 2, t),
      1,
    );
  });

  it("ends with each group having read every record", () => {
    expect(CAUGHT_UP).toBeLessThan(END);
    const rows = summary(FINAL);
    expect(
      rows.map((r) => [r.logEnd, r.shipping.read, r.analytics.read]),
    ).toEqual(PARTITIONS.map(() => [RECORDS, RECORDS, RECORDS]));
    expect(rows.map((r) => r.shipping.owner.name)).toEqual(["1", "1", "2"]);
    expect(rows.map((r) => r.analytics.owner.name)).toEqual(["A", "B", "C"]);
  });

  it("steps phase by phase to the end", () => {
    expect(STOPS).toEqual([PHASES[1].start, PHASES[2].start, END]);
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(WRITES_END)).toBe(1);
    expect(phaseAt(END)).toBe(PHASES.length - 1);
  });
});
