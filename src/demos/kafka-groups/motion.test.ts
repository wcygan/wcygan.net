import { describe, expect, it } from "vitest";
import { END, flight, GROUPS, PARTITIONS, RECORDS } from "./model";
import {
  partitionZ,
  PRODUCER,
  PRODUCER_Y,
  RECORD,
  RECORD_Y,
  RECORD_Z,
  slotX,
} from "./layout";
import { bars, recordPose } from "./motion";

const FRAME = 1 / 120;
const frames = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);

// Everything the scene draws at `seconds`.
function sample(seconds: number) {
  return [
    ...PARTITIONS.flatMap((p) =>
      Array.from({ length: RECORDS }, (_, o) => {
        const r = recordPose(p, o, seconds);
        return [r.x, r.y, r.z, r.label];
      }).flat(),
    ),
    ...GROUPS.flatMap((g) =>
      PARTITIONS.flatMap((p) => {
        const b = bars(g, p, seconds);
        return [...b.read, ...b.backlog, b.stem];
      }),
    ),
  ];
}

describe("Consumer groups motion", () => {
  it("never jumps between frames across the whole story", () => {
    let previous = sample(0);
    for (const seconds of frames) {
      const current = sample(seconds);
      current.forEach((v, i) => {
        expect(Math.abs(v - previous[i])).toBeLessThan(0.08);
      });
      previous = current;
    }
  });

  it("produces every record from inside the producer into its slot", () => {
    for (const p of PARTITIONS) {
      const before = recordPose(p, 0, 0);
      expect(before.visible).toBe(false);
      expect(before.x).toBe(PRODUCER.x);
      expect(before.y + RECORD[1] / 2).toBeLessThan(
        PRODUCER_Y + PRODUCER.size[1] / 2,
      );
      for (let o = 0; o < RECORDS; o++) {
        const r = recordPose(p, o, END);
        expect([r.x, r.y, r.z, r.label]).toEqual([
          slotX(o),
          RECORD_Y,
          partitionZ(p) + RECORD_Z,
          1,
        ]);
      }
    }
  });

  it("streams appends with several records in flight at once", () => {
    const inFlight = PARTITIONS.flatMap((p) =>
      Array.from({ length: RECORDS }, (_, o) => flight(p, o, 3)),
    ).filter((s) => s > 0 && s < 1);
    expect(inFlight.length).toBeGreaterThan(1);
  });

  it("keeps every backlog bar between the cursor and the log end", () => {
    for (const seconds of frames) {
      for (const g of GROUPS) {
        for (const p of PARTITIONS) {
          const { read, backlog, stem } = bars(g, p, seconds);
          expect(read[1]).toBe(stem);
          expect(backlog[0]).toBe(stem);
          expect(backlog[1]).toBeGreaterThanOrEqual(stem - 1e-9);
        }
      }
    }
  });

  it("ends with no backlog anywhere", () => {
    for (const g of GROUPS) {
      for (const p of PARTITIONS) {
        const { backlog } = bars(g, p, END);
        expect(backlog[1] - backlog[0]).toBeLessThan(1e-6);
      }
    }
  });
});
