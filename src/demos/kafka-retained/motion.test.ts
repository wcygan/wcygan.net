import { describe, expect, it } from "vitest";
import { CAPACITY, END, GROUPS, INITIAL_LOG, landingTime } from "./model";
import { LANE_Y, laneZ, PRODUCER, RECORD, RECORD_Y, slotX } from "./layout";
import { copyPose, flagX, lanePose, recordPose } from "./motion";

const FRAME = 1 / 120;
const FRAMES = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);
const MAX_STEP = 0.12;

describe("Consumer positions motion", () => {
  it("moves records, cursors, bars, and the log-end flag without jumps", () => {
    let prev = snap(0).values;
    for (const t of FRAMES) {
      const next = snap(t).values;
      next.forEach((value, i) => {
        expect(Math.abs(value - prev[i])).toBeLessThan(MAX_STEP);
      });
      prev = next;
    }
  });

  it("moves each fetched copy continuously while it is in flight", () => {
    for (const group of GROUPS) {
      let previous = copyPose(group, 0);
      for (const t of FRAMES) {
        const pose = copyPose(group, t);
        if (
          pose.visible &&
          previous.visible &&
          pose.offset === previous.offset
        ) {
          expect(Math.abs(pose.y - previous.y)).toBeLessThan(MAX_STEP);
          expect(Math.abs(pose.z - previous.z)).toBeLessThan(MAX_STEP);
        }
        previous = pose;
      }
    }
  });

  it("launches records inside the producer and lands them exactly in their slots", () => {
    for (let offset = INITIAL_LOG; offset < CAPACITY; offset++) {
      const start = recordPose(offset, landingTime(offset) - 1);
      expect(start.x).toBe(PRODUCER.x);
      expect(start.y + RECORD[1] / 2).toBeLessThan(
        PRODUCER.y + PRODUCER.size[1] / 2,
      );
      const rest = recordPose(offset, landingTime(offset));
      expect(rest.x).toBeCloseTo(slotX(offset), 10);
      expect(rest.y).toBeCloseTo(RECORD_Y, 10);
      expect(rest.label).toBe(1);
    }
  });

  it("ends each copy in its group's lane", () => {
    for (const [index, group] of GROUPS.entries()) {
      const arriving = FRAMES.map((t) => copyPose(group, t)).filter(
        (pose) => pose.visible && pose.z > laneZ(index) * 0.97,
      );
      expect(arriving.length).toBeGreaterThan(0);
      for (const pose of arriving) {
        expect(pose.y).toBeLessThan(LANE_Y + 0.4);
      }
    }
  });
});

function snap(t: number) {
  const values: number[] = [flagX(t)];
  for (let offset = 0; offset < CAPACITY; offset++) {
    const pose = recordPose(offset, t);
    values.push(pose.x, pose.y, pose.label);
  }
  for (const group of GROUPS) {
    const lane = lanePose(group, t);
    values.push(lane.cursor, ...lane.read, ...lane.lag);
  }
  return { values };
}
