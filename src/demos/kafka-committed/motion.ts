/**
 * Scene poses as pure functions of seconds. Each processed record is one
 * copy for its whole life: it starts hidden inside the record in the log and
 * comes to rest on its lane, stacked above any earlier copy of the same
 * record. The record itself never moves.
 */
import {
  committedMarker,
  position,
  processingProgress,
  smooth,
  type LaneId,
  type Processing,
} from "./model";
import { edgeX, LANE_Z, RECORD_Y, slotX, tileY } from "./layout";

const ARC = 0.7;

export function tilePose(lane: LaneId, p: Processing, seconds: number) {
  const s = processingProgress(p, seconds);
  // Travel and arc share one eased parameter, so the copy settles with no
  // remaining velocity.
  const e = smooth(s);
  const endY = tileY(p.level);
  return {
    x: slotX(p.offset),
    y: RECORD_Y + (endY - RECORD_Y) * e + Math.sin(Math.PI * e) * ARC,
    z: LANE_Z[lane] * e,
    visible: s > 0,
  };
}

/** Each lane's markers on the offset axis. */
export function markers(lane: LaneId, seconds: number) {
  const at = position(lane, seconds);
  const saved = committedMarker(lane, seconds);
  return {
    cursor: edgeX(at),
    flag: edgeX(saved),
    // The gap between the two is what a crash now would cost.
    gap: [edgeX(Math.min(at, saved)), edgeX(Math.max(at, saved))] as const,
  };
}
