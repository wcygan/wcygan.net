/**
 * Scene poses as pure functions of seconds. Each record is one object from
 * launch to rest: it starts hidden inside the producer and ends exactly in
 * its slot on the leader's log. Metadata payloads fade in and out at the
 * ends of their hop, so nothing pops.
 */
import {
  BOOTSTRAP,
  cachedAt,
  CACHE_FADE,
  FLIGHT,
  RECORDS,
  REQUEST,
  RESPONSE,
  type LeaderRecord,
} from "./model";
import {
  ARC,
  BROKER_BOX,
  brokerZ,
  PAYLOAD_ARC,
  PRODUCER,
  RECORD_Y,
  slotX,
} from "./layout";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);

/** 0 before launch, 1 at rest. */
export function flight(record: LeaderRecord, seconds: number) {
  if (seconds >= record.land - 1e-9) return 1;
  return clamp01((seconds - record.launch) / FLIGHT);
}

export function recordPose(record: LeaderRecord, seconds: number) {
  const s = flight(record, seconds);
  // One eased parameter drives every axis, so the record settles into its
  // slot with zero velocity instead of stopping abruptly.
  const e = smooth(s);
  const z = brokerZ(record.broker);
  return {
    x: PRODUCER.x + (slotX(record.slot) - PRODUCER.x) * e,
    y: PRODUCER.y + (RECORD_Y - PRODUCER.y) * e + Math.sin(Math.PI * e) * ARC,
    z: PRODUCER.z + (z - PRODUCER.z) * e,
    visible: s > 0,
    // The key appears only as the record settles, after it has passed over
    // the records already in the log.
    label: smooth(clamp01((s - 0.9) / 0.1)),
  };
}

// From beside the producer to the top of the bootstrap broker's box, so the
// payload sinks into the broker rather than stopping over its name.
export const HOP_FROM: [number, number] = [
  PRODUCER.x + PRODUCER.size[0] / 2 + 0.55,
  PRODUCER.z,
];
export const HOP_TO: [number, number] = [BROKER_BOX.x, brokerZ(BOOTSTRAP)];
const HOP_FROM_Y = PRODUCER.y;
const HOP_TO_Y = BROKER_BOX.size[1] - 0.15;

function hop(
  window: { start: number; end: number },
  seconds: number,
  reverse: boolean,
) {
  const p = clamp01((seconds - window.start) / (window.end - window.start));
  const e = smooth(p);
  const [a, b] = reverse ? [HOP_TO, HOP_FROM] : [HOP_FROM, HOP_TO];
  const fade =
    smooth(clamp01(p / 0.15)) * (1 - smooth(clamp01((p - 0.85) / 0.15)));
  // The pill rises out of the producer and sinks into the broker's box top;
  // its label shows only mid-flight, clear of both actors' names.
  const [ya, yb] = reverse ? [HOP_TO_Y, HOP_FROM_Y] : [HOP_FROM_Y, HOP_TO_Y];
  return {
    x: a[0] + (b[0] - a[0]) * e,
    y: ya + (yb - ya) * e + Math.sin(Math.PI * e) * PAYLOAD_ARC,
    z: a[1] + (b[1] - a[1]) * e,
    opacity: fade,
    visible: fade > 0.001,
    label:
      smooth(clamp01((p - 0.28) / 0.12)) *
      (1 - smooth(clamp01((p - 0.6) / 0.12))),
  };
}

/** The metadata request, producer → bootstrap broker. */
export const requestPose = (seconds: number) => hop(REQUEST, seconds, false);
/** The leader map, bootstrap broker → producer. */
export const responsePose = (seconds: number) => hop(RESPONSE, seconds, true);

/** How visible a partition's cache row is: it fills as the reply is read. */
export const cacheRow = (partition: number, seconds: number) =>
  smooth(clamp01((seconds - cachedAt(partition)) / CACHE_FADE));

/**
 * A cache row lights up as a record for its partition launches: the lookup
 * that picks the destination broker. Rises quickly, then fades.
 */
export function cacheLookup(partition: number, seconds: number) {
  let glow = 0;
  for (const record of RECORDS) {
    if (record.partition !== partition) continue;
    const d = seconds - record.launch;
    if (d < 0) continue;
    const value =
      d < 0.15 ? smooth(d / 0.15) : 1 - smooth(clamp01((d - 0.15) / 0.45));
    glow = Math.max(glow, value);
  }
  return glow;
}
