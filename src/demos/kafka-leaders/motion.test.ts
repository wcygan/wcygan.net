import { describe, expect, it } from "vitest";
import {
  BOOTSTRAP,
  END,
  PARTITIONS,
  RECORDS,
  REQUEST,
  RESPONSE,
} from "./model";
import {
  BROKER_BOX,
  brokerZ,
  PRODUCER,
  RECORD,
  RECORD_Y,
  slotX,
} from "./layout";
import {
  cacheLookup,
  cacheRow,
  recordPose,
  requestPose,
  responsePose,
} from "./motion";

const FRAME = 1 / 120;
const times = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);

describe("Partition Leaders motion", () => {
  it("moves records, payloads and cache rows without jumps", () => {
    let previous = null as null | ReturnType<typeof sample>;
    function sample(t: number) {
      return {
        records: RECORDS.map((r) => recordPose(r, t)),
        ask: requestPose(t),
        reply: responsePose(t),
        rows: Array.from({ length: PARTITIONS }, (_, p) => [
          cacheRow(p, t),
          cacheLookup(p, t),
        ]),
      };
    }
    for (const t of times) {
      const now = sample(t);
      if (previous) {
        now.records.forEach((pose, i) => {
          const before = previous!.records[i];
          if (!pose.visible || !before.visible) return;
          expect(Math.abs(pose.x - before.x)).toBeLessThan(0.12);
          expect(Math.abs(pose.y - before.y)).toBeLessThan(0.12);
          expect(Math.abs(pose.z - before.z)).toBeLessThan(0.12);
          expect(Math.abs(pose.label - before.label)).toBeLessThan(0.12);
        });
        for (const key of ["ask", "reply"] as const) {
          expect(Math.abs(now[key].label - previous[key].label)).toBeLessThan(
            0.12,
          );
          expect(Math.abs(now[key].y - previous[key].y)).toBeLessThan(0.12);
          expect(Math.abs(now[key].x - previous[key].x)).toBeLessThan(0.12);
          expect(
            Math.abs(now[key].opacity - previous[key].opacity),
          ).toBeLessThan(0.12);
        }
        now.rows.forEach(([shown, glow], p) => {
          expect(Math.abs(shown - previous!.rows[p][0])).toBeLessThan(0.12);
          expect(Math.abs(glow - previous!.rows[p][1])).toBeLessThan(0.12);
        });
      }
      previous = now;
    }
  });

  it("launches each record hidden inside the producer", () => {
    for (const record of RECORDS) {
      const start = recordPose(record, record.launch);
      expect(start.visible).toBe(false);
      const first = recordPose(record, record.launch + FRAME);
      expect(Math.abs(first.x - PRODUCER.x)).toBeLessThan(PRODUCER.size[0] / 2);
      expect(first.y + RECORD[1] / 2).toBeLessThan(
        PRODUCER.y + PRODUCER.size[1] / 2 + 0.05,
      );
    }
  });

  it("lands each record exactly in its slot on the leader", () => {
    for (const record of RECORDS) {
      const rest = recordPose(record, record.land);
      expect(rest.x).toBeCloseTo(slotX(record.slot), 10);
      expect(rest.y).toBeCloseTo(RECORD_Y, 10);
      expect(rest.z).toBeCloseTo(brokerZ(record.broker), 10);
      expect(rest.label).toBe(1);
      expect(recordPose(record, END)).toEqual(rest);
    }
  });

  it("carries metadata to the bootstrap broker and back, fading at the ends", () => {
    expect(requestPose(REQUEST.start).visible).toBe(false);
    expect(requestPose(REQUEST.end).visible).toBe(false);
    const arrive = requestPose(REQUEST.end - 1e-6);
    expect(arrive.x).toBeCloseTo(BROKER_BOX.x, 3);
    expect(arrive.z).toBeCloseTo(brokerZ(BOOTSTRAP), 3);
    expect(responsePose(RESPONSE.end).visible).toBe(false);
    expect(responsePose((RESPONSE.start + RESPONSE.end) / 2).opacity).toBe(1);
  });

  it("lights a cache row when a record for its partition launches", () => {
    for (const record of RECORDS) {
      expect(cacheLookup(record.partition, record.launch + 0.15)).toBeCloseTo(
        1,
        5,
      );
    }
    expect(cacheLookup(0, 0)).toBe(0);
  });

  it("keeps something moving until the summary", () => {
    let still = 0;
    let longest = 0;
    let previous = null as null | string;
    for (const t of times) {
      if (t > RECORDS.at(-1)!.land) break;
      const key = JSON.stringify([
        RECORDS.map((r) => recordPose(r, t)),
        requestPose(t),
        responsePose(t),
        Array.from({ length: PARTITIONS }, (_, p) => cacheRow(p, t)),
      ]);
      still = key === previous ? still + FRAME : 0;
      longest = Math.max(longest, still);
      previous = key;
    }
    expect(longest).toBeLessThan(0.6);
  });
});
