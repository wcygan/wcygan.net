import { END, TOTAL } from "./model";

export type Point = [number, number, number];

// One slot per offset, plus the slot where the next record would land.
export const SLOT = 0.36;
export const slotX = (offset: number) => (offset - TOTAL / 2) * SLOT;
export const edgeX = (offset: number) => slotX(offset) - SLOT / 2;
export const LOG_LEFT = edgeX(0) - 0.1;
export const LOG_RIGHT = edgeX(TOTAL + 1) + 0.1;
export const LOG_WIDTH = LOG_RIGHT - LOG_LEFT;
export const LOG_DEPTH = 0.9;
export const SLAB_TOP = 0;
export const RECORD: Point = [0.28, 0.3, 0.6];
export const RECORD_Y = SLAB_TOP + RECORD[1] / 2;

/** The producer hovers over the head of the log and drops records into it. */
export const PRODUCER = { y: 1.05, size: [0.5, 0.5, 0.72] as Point, lead: 0.1 };

/** The consumer rides a lane in front of the log, at its read position. */
export const LANE_Z = 1.05;
export const LANE_DEPTH = 0.6;
export const LANE_TOP = -0.14;
export const CONSUMER = { size: [0.5, 0.4, 0.46] as Point, trail: 0.3 };

/** The lag chart stands on a wall behind the log; x is time, y is lag. */
export const CHART = {
  z: -2.3,
  left: LOG_LEFT,
  right: LOG_RIGHT,
  bottom: 2.2,
  top: 3.9,
  plotLeft: LOG_LEFT + 0.55,
  plotRight: LOG_RIGHT - 0.3,
  maxLag: 8,
};
export const chartX = (seconds: number) =>
  CHART.plotLeft +
  (CHART.plotRight - CHART.plotLeft) * Math.min(1, Math.max(0, seconds / END));
export const chartY = (lag: number) =>
  CHART.bottom + (CHART.top - CHART.bottom) * (lag / CHART.maxLag);

export const TARGET: Point = [0.35, 1.75, -0.5];
