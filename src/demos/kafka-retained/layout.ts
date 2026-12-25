import { CAPACITY } from "./model";

export type Point = [number, number, number];

// One slot per offset, plus the empty slot where the next append lands.
export const SLOT = 0.62;
export const slotX = (offset: number) => (offset - CAPACITY / 2) * SLOT;
export const edgeX = (offset: number) => slotX(offset) - SLOT / 2;
export const LOG_WIDTH = (CAPACITY + 1) * SLOT + 0.2;
export const RECORD: Point = [0.46, 0.42, 0.7];
export const RECORD_Y = 0.16;
export const PRODUCER = {
  x: slotX(CAPACITY) + 1.25,
  y: 0.2,
  size: [0.8, 0.9, 0.8] as Point,
};
export const LANE_Y = -0.2;
export const LANE_DEPTH = 0.5;
export const laneZ = (index: number) => 1.35 + index * 0.82;
export const TARGET: Point = [0.1, 0, 1.25];
