import { describe, expect, it } from "vitest";
import { RACE_LAST_STEP, raceSnapshot, saveOrder } from "./model";

const lanes = (step: number) => {
  const [unchecked, checked] = raceSnapshot(step).lanes;
  return { unchecked, checked };
};

describe("saveOrder", () => {
  const row = { receipt: "sent", plan: "pending", version: 8 } as const;
  const stale = { receipt: "pending", plan: "active", version: 7 } as const;

  it("changes nothing when the version check fails", () => {
    expect(saveOrder(row, stale, true)).toEqual({ row, rowsChanged: 0 });
  });

  it("overwrites newer data when nothing checks the version", () => {
    expect(saveOrder(row, stale, false)).toEqual({
      row: { receipt: "pending", plan: "active", version: 9 },
      rowsChanged: 1,
    });
  });
});

describe("raceSnapshot", () => {
  it("starts both lanes from the same read", () => {
    const { unchecked, checked } = lanes(0);
    expect(unchecked.row).toEqual(checked.row);
    for (const lane of [unchecked, checked]) {
      expect(lane.a).toEqual({ readVersion: 7, rowsChanged: null });
      expect(lane.b).toEqual({ readVersion: 7, rowsChanged: null });
    }
  });

  it("keeps the lanes identical until Step B saves its old copy", () => {
    const { unchecked, checked } = lanes(1);
    expect(unchecked.row).toEqual({
      receipt: "sent",
      plan: "pending",
      version: 8,
    });
    expect(checked.row).toEqual(unchecked.row);
  });

  it("loses the receipt without a check, although both writes report success", () => {
    for (const step of [2, 3, 4]) {
      const { unchecked } = lanes(step);
      expect(unchecked.a.rowsChanged).toBe(1);
      expect(unchecked.b.rowsChanged).toBe(1);
      expect(unchecked.row).toEqual({
        receipt: "pending",
        plan: "active",
        version: 9,
      });
      expect(unchecked.receiptLost).toBe(true);
    }
  });

  it("rejects the stale save, rereads, and keeps both changes with a check", () => {
    expect(lanes(2).checked.b).toEqual({ readVersion: 7, rowsChanged: 0 });
    expect(lanes(2).checked.row.version).toBe(8);
    expect(lanes(3).checked.b).toEqual({ readVersion: 8, rowsChanged: null });
    const { checked } = lanes(RACE_LAST_STEP);
    expect(checked.b).toEqual({ readVersion: 8, rowsChanged: 1 });
    expect(checked.row).toEqual({
      receipt: "sent",
      plan: "active",
      version: 9,
    });
    expect(checked.bothSaved).toBe(true);
    expect(checked.receiptLost).toBe(false);
  });

  it("clamps steps outside the lesson", () => {
    expect(raceSnapshot(-1)).toEqual(raceSnapshot(0));
    expect(raceSnapshot(99)).toEqual(raceSnapshot(RACE_LAST_STEP));
  });
});
