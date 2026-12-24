/**
 * Scene poses as pure functions of seconds on the model's single clock. Each
 * record is one object from launch to rest: it starts hidden inside the
 * producer and lands exactly in its slot. Cursors and bars follow the model's
 * continuous positions, so the producer and both groups move at once.
 */
import {
  flight,
  logEnd,
  position,
  smooth,
  type GroupId,
  type PartitionId,
} from "./model";
import {
  edgeX,
  partitionZ,
  PRODUCER,
  RECORD_Y,
  RECORD_Z,
  slotX,
} from "./layout";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
// Two-term form so e = 0 and e = 1 return the endpoints exactly.
const lerp = (a: number, b: number, e: number) => a * (1 - e) + b * e;

/**
 * Travel and arc share one eased parameter, so a record settles at zero
 * velocity instead of stopping abruptly.
 */
export function recordPose(p: PartitionId, offset: number, seconds: number) {
  const s = flight(p, offset, seconds);
  const e = smooth(s);
  return {
    x: lerp(PRODUCER.x, slotX(offset), e),
    // sin(π) is not exactly 0 in floating point; rest exactly on the slab.
    y: e >= 1 ? RECORD_Y : RECORD_Y + Math.sin(Math.PI * e) * 0.6,
    z: partitionZ(p) + RECORD_Z,
    visible: s > 0,
    // The offset appears as the record settles, never mid-flight.
    label: smooth(clamp01((s - 0.8) / 0.2)),
  };
}

/** One group's read and backlog bars in partition `p`, as x ranges. */
export function bars(group: GroupId, p: PartitionId, seconds: number) {
  const at = edgeX(position(group, p, seconds));
  return {
    read: [edgeX(0), at] as const,
    backlog: [at, edgeX(logEnd(p, seconds))] as const,
    stem: at,
  };
}
