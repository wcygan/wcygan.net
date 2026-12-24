/**
 * Scene poses as pure functions of seconds, so every curve is deterministic,
 * scrubbable, and testable for jumps. Each record is one object from launch
 * to rest: it starts hidden inside the producer and ends exactly in its slot.
 * A fetch copies a record into a group's lane; the stored record stays.
 */
import {
  flight,
  GROUPS,
  logEnd,
  position,
  reading,
  smooth,
  type GroupId,
} from "./model";
import { edgeX, LANE_Y, laneZ, PRODUCER, RECORD_Y, slotX } from "./layout";

const ARC = 0.6;
const COPY_ARC = 0.7;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function recordPose(offset: number, seconds: number) {
  const s = flight(offset, seconds);
  // Arc and travel share one eased parameter, so the record's vertical and
  // horizontal velocity both reach zero as it lands.
  const e = smooth(s);
  return {
    x: PRODUCER.x + (slotX(offset) - PRODUCER.x) * e,
    y: PRODUCER.y + (RECORD_Y - PRODUCER.y) * e + Math.sin(Math.PI * e) * ARC,
    visible: s > 0,
    // The offset label fades in once the record is well clear of the
    // producer and its label.
    label: smooth(clamp01((s - 0.35) / 0.3)),
  };
}

/**
 * The copy a group is fetching: it rises from the stored record and lands
 * in the group's lane as the group's position crosses that record.
 */
export function copyPose(group: GroupId, seconds: number) {
  const p = position(group, seconds);
  const offset = Math.floor(p + 1e-6);
  const fraction = p - offset;
  const visible = reading(group, seconds) && fraction > 0.02 && fraction < 0.98;
  const s = smooth(fraction);
  const z = laneZ(GROUPS.indexOf(group));
  return {
    visible,
    offset,
    x: slotX(offset),
    y:
      RECORD_Y +
      (LANE_Y + 0.2 - RECORD_Y) * s +
      Math.sin(Math.PI * s) * COPY_ARC,
    z: z * s,
    scale: 1 - 0.35 * s,
  };
}

/** A group's lane: read records behind its cursor, lag up to the log end. */
export function lanePose(group: GroupId, seconds: number) {
  const cursor = edgeX(position(group, seconds));
  return {
    cursor,
    read: [edgeX(0), cursor] as const,
    lag: [cursor, edgeX(logEnd(seconds))] as const,
  };
}

/** The log-end flag glides one slot as each record descends into place. */
export const flagX = (seconds: number) => edgeX(logEnd(seconds));
