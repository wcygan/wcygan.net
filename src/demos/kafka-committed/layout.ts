import { RECORDS, type LaneId } from "./model";

export type Point = [number, number, number];

// One slot per offset, plus the slot a finished consumer points at.
export const SLOT = 0.62;
export const slotX = (offset: number) => (offset - (RECORDS - 1) / 2) * SLOT;
export const edgeX = (offset: number) => slotX(offset) - SLOT / 2;
export const LOG_LEFT = edgeX(0) - 0.15;
export const LOG_RIGHT = edgeX(RECORDS) + 0.15;
export const LOG_WIDTH = LOG_RIGHT - LOG_LEFT;
export const LOG_DEPTH = 1;
export const RECORD: Point = [0.46, 0.42, 0.6];
export const RECORD_Y = RECORD[1] / 2 - 0.05;

/** Each consumer's lane, in front of the log; "before" is nearest the camera. */
export const LANE_Z: Record<LaneId, number> = { after: 1.75, before: 4.05 };
export const LANE_DEPTH = 0.8;
export const LANE_TOP = -0.14;

/** A processed record's copy, stacked by how many times it was processed. */
export const TILE: Point = [0.36, 0.17, 0.36];
export const tileY = (level: number) =>
  LANE_TOP + TILE[1] / 2 + level * (TILE[1] + 0.03);

/** Each lane's title and readouts sit to the right of its end. */
export const READOUT_X = LOG_RIGHT + 0.3;

/** Offsets are numbered in front of the nearest lane, like an axis. */
export const AXIS_Z = LANE_Z.before + LANE_DEPTH / 2 + 0.35;

export const TARGET: Point = [1.05, 0, 2.15];
