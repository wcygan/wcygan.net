import type { BrokerId } from "./model";
import { CAPACITY } from "./model";

export type Point = [number, number, number];

/** The producer on the left; its leader cache sits in front of it. */
export const PRODUCER = {
  x: -5.5,
  y: 0.45,
  z: 0,
  size: [0.9, 0.9, 0.9] as Point,
};
export const CACHE = { x: -5.5, z: 1.8, size: [1.9, 0.06, 1.25] as Point };

/** One row per broker, back to front: Broker 0, 1, 2. */
export const brokerZ = (broker: BrokerId) => (broker - 1) * 2.2;
export const BROKER_BOX = { x: -1.85, size: [0.8, 0.7, 0.95] as Point };
/** Broker names sit on the floor left of each box, clear of the row behind. */
export const BROKER_LABEL_X = BROKER_BOX.x - BROKER_BOX.size[0] / 2 - 1;
/** Routes fan out from the producer here, left of the broker names. */
export const ROUTE_JUNCTION_X = -4.55;

// One slot per record in the leader's log for its partition.
export const SLOT = 0.56;
export const slotX = (slot: number) => -1 + slot * SLOT;
export const LOG = {
  left: slotX(0) - SLOT / 2 - 0.1,
  right: slotX(CAPACITY - 1) + SLOT / 2 + 0.1,
  depth: 0.9,
};
export const PLATFORM = {
  left: BROKER_LABEL_X - 0.8,
  right: LOG.right + 0.15,
  depth: 1.35,
};
export const SLAB_TOP = 0;
export const RECORD: Point = [0.36, 0.36, 0.58];
export const RECORD_Y = SLAB_TOP + RECORD[1] / 2;

/** Records leave from inside the producer and arc over the broker boxes. */
export const ARC = 1.35;

/** Metadata payloads arc between the producer and the bootstrap broker. */
export const PAYLOAD_ARC = 2.2;
export const PAYLOAD: Point = [0.32, 0.2, 0.32];

export const TARGET: Point = [-2.2, 0.3, 0];
