import { PARTITIONS, RECORDS, type GroupId, type PartitionId } from "./model";

export type Point = [number, number, number];

// One slot per offset, plus the empty slot for the next record.
export const SLOT = 0.5;
export const slotX = (offset: number) => (offset - RECORDS / 2) * SLOT;
export const edgeX = (offset: number) => slotX(offset) - SLOT / 2;
export const partitionZ = (p: PartitionId) => (p - 1) * 1.3;
export const LANE_DEPTH = 1.02;
export const SLAB_TOP = -0.05;
export const RECORD: Point = [0.36, 0.34, 0.4];
export const RECORD_Y = SLAB_TOP + RECORD[1] / 2;
/** Records sit toward the back of the lane, leaving the front for progress. */
export const RECORD_Z = -0.17;

export const FIRST = partitionZ(PARTITIONS[0]);
export const LAST = partitionZ(PARTITIONS[PARTITIONS.length - 1]);
/** Depth of a box that spans every partition. */
export const ALL_PARTITIONS_DEPTH = LAST - FIRST + 0.8;

/**
 * Left to right: the producer, the three partition logs, then both consumer
 * groups. Each partition row ends at its Shipping owner, then its Analytics
 * owner, so ownership reads along the row.
 */
export const PRODUCER = {
  x: edgeX(0) - 1.55,
  size: [0.8, 0.6, ALL_PARTITIONS_DEPTH] as Point,
};
export const PRODUCER_Y = SLAB_TOP + PRODUCER.size[1] / 2;
export const LANE_LEFT = edgeX(0) - 0.9;
/** Partition names sit at the lane start, clear of the first record. */
export const PARTITION_LABEL_X = edgeX(0) - 0.55;
export const DOCK_X: Record<GroupId, number> = {
  shipping: edgeX(RECORDS) + 1.05,
  analytics: edgeX(RECORDS) + 2.45,
};
export const LANE_RIGHT = DOCK_X.analytics + 0.6;
export const LANE_CENTER = (LANE_LEFT + LANE_RIGHT) / 2;
export const LANE_WIDTH = LANE_RIGHT - LANE_LEFT;

/** A member box is this deep per partition it owns. */
export const MEMBER: Point = [0.9, 0.42, 0.8];
export const MEMBER_Y = SLAB_TOP + MEMBER[1] / 2;
export const PLATFORM = {
  w: MEMBER[0] + 0.4,
  z: (FIRST + LAST) / 2,
  d: LAST - FIRST + LANE_DEPTH + 0.3,
};
export const PLATFORM_Y = SLAB_TOP - 0.24;

/**
 * Each group's progress runs on its own line in front of the records, where
 * the camera sees it: Shipping nearer the records, Analytics at the front.
 */
export const BAR_Z: Record<GroupId, number> = {
  shipping: 0.17,
  analytics: 0.37,
};

export const TARGET: Point = [0.6, 0, 0];
