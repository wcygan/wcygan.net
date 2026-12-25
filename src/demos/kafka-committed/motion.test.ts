import { describe, expect, it } from "vitest";
import {
  committedMarker,
  down,
  END,
  LANES,
  position,
  RESTART,
  SCHEDULES,
  skipMark,
  skipped,
} from "./model";
import { LANE_Z, slotX, tileY } from "./layout";
import { markers, tilePose } from "./motion";

const FRAME = 1 / 120;
const frames = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);

describe("Committed offsets motion", () => {
  it("moves every marker, copy, and mark without a jump between frames", () => {
    for (const lane of LANES) {
      let last = markers(lane, 0);
      let tiles = SCHEDULES[lane].processings.map((p) => tilePose(lane, p, 0));
      let marks = skipped(lane).map((o) => skipMark(lane, o, 0));
      let tint = down(0);
      for (const t of frames) {
        const now = markers(lane, t);
        expect(Math.abs(now.cursor - last.cursor)).toBeLessThan(0.08);
        expect(Math.abs(now.flag - last.flag)).toBeLessThan(0.08);
        last = now;
        const poses = SCHEDULES[lane].processings.map((p) =>
          tilePose(lane, p, t),
        );
        poses.forEach((pose, i) => {
          const d = Math.hypot(
            pose.x - tiles[i].x,
            pose.y - tiles[i].y,
            pose.z - tiles[i].z,
          );
          expect(d).toBeLessThan(0.1);
        });
        tiles = poses;
        const nextMarks = skipped(lane).map((o) => skipMark(lane, o, t));
        nextMarks.forEach((mark, i) =>
          expect(Math.abs(mark - marks[i])).toBeLessThan(0.08),
        );
        marks = nextMarks;
        expect(Math.abs(down(t) - tint)).toBeLessThan(0.08);
        tint = down(t);
      }
    }
  });

  it("launches each copy inside its record and lands it exactly on the lane", () => {
    for (const lane of LANES) {
      for (const p of SCHEDULES[lane].processings) {
        expect(tilePose(lane, p, p.start).visible).toBe(false);
        const rest = tilePose(lane, p, p.end);
        expect(rest.x).toBeCloseTo(slotX(p.offset), 10);
        expect(rest.y).toBeCloseTo(tileY(p.level), 10);
        expect(rest.z).toBeCloseTo(LANE_Z[lane], 10);
      }
    }
  });

  it("stacks a replayed record's copy on top of its first copy", () => {
    const replays = SCHEDULES.after.processings.filter((p) => p.level > 0);
    expect(replays.map((p) => p.offset)).toEqual([4, 5]);
    for (const p of replays) {
      expect(tilePose("after", p, END).y).toBeGreaterThan(tileY(0));
    }
  });

  it("slides the restarted consumer to its committed offset", () => {
    for (const lane of LANES) {
      const resume = SCHEDULES[lane].resume;
      expect(position(lane, RESTART)).toBe(6);
      expect(position(lane, RESTART + 0.6)).toBeCloseTo(resume, 10);
      expect(committedMarker(lane, RESTART)).toBeCloseTo(resume, 10);
    }
  });

  it("marks a skipped record only as the restart passes over it", () => {
    for (const offset of skipped("before")) {
      expect(skipMark("before", offset, RESTART - 0.01)).toBe(0);
      expect(skipMark("before", offset, END)).toBe(1);
    }
  });

  it("never pauses for more than 0.6 s before the end", () => {
    let still = 0;
    let previous = LANES.map((lane) => markers(lane, 0));
    for (const t of frames.slice(1)) {
      const now = LANES.map((lane) => markers(lane, t));
      const tiles = LANES.flatMap((lane) =>
        SCHEDULES[lane].processings.map((p) => tilePose(lane, p, t).y),
      );
      const before = LANES.flatMap((lane) =>
        SCHEDULES[lane].processings.map((p) => tilePose(lane, p, t - FRAME).y),
      );
      const moved =
        now.some(
          (m, i) =>
            Math.abs(m.cursor - previous[i].cursor) > 1e-6 ||
            Math.abs(m.flag - previous[i].flag) > 1e-6,
        ) ||
        tiles.some((y, i) => Math.abs(y - before[i]) > 1e-6) ||
        Math.abs(down(t) - down(t - FRAME)) > 1e-6;
      still = moved ? 0 : still + FRAME;
      if (t < END - 0.6) expect(still).toBeLessThanOrEqual(0.6 + 1e-6);
      previous = now;
    }
  });
});
