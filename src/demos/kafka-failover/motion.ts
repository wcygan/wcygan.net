/**
 * Scene poses as pure functions of seconds. Every flight rides the polyline
 * of its track; each record is one object from launch to rest; markers,
 * pads, and the leader badge blend continuously.
 */
import {
  CRASH,
  DROP,
  flightById,
  FLIGHTS,
  type BrokerId,
  type Flight,
  type TrackId,
} from "./model";
import {
  badgePoint,
  controllerPort,
  flightPath,
  heartbeatFrom,
  type Point,
} from "./layout";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);
const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const length = (a: Point, b: Point) =>
  Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** The point a fraction of the way along a polyline, by distance. */
export function pointAlong(points: readonly Point[], fraction: number): Point {
  const lengths = points.slice(1).map((p, i) => length(points[i], p));
  let distance = lengths.reduce((sum, l) => sum + l, 0) * clamp01(fraction);
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i]) {
      return lerp(
        points[i],
        points[i + 1],
        lengths[i] ? distance / lengths[i] : 1,
      );
    }
    distance -= lengths[i];
  }
  return points[points.length - 1];
}

/** Progress through a flight, 0 before launch and 1 on arrival. */
export function progress(flight: Flight, seconds: number) {
  if (seconds >= flight.end - 1e-9) return 1;
  return clamp01((seconds - flight.start) / (flight.end - flight.start));
}

/** Position along a flight's path; easing gives soft departures and landings. */
export const flightPoint = (flight: Flight, seconds: number): Point =>
  pointAlong(flightPath(flight), smooth(progress(flight, seconds)));

/**
 * A moving thing names itself once it has left its sender, so its label
 * never sits on the labels it departs from.
 */
const named = (flight: Flight, seconds: number) =>
  smooth(clamp01((seconds - flight.start - 0.15) / 0.2));

/** Signals (fetch, ack, metadata, reject) exist only while travelling. */
export function signalPose(flight: Flight, seconds: number) {
  const s = progress(flight, seconds);
  const travelling = s > 0 && s < 1;
  // Fade in as they leave and out as they arrive, over fixed times so short
  // flights fade as gently as long ones.
  const opacity = travelling
    ? Math.min(
        smooth(clamp01((seconds - flight.start) / 0.18)),
        smooth(clamp01((flight.end - seconds) / 0.2)),
      )
    : 0;
  return {
    point: flightPoint(flight, seconds),
    opacity,
    label: flight.label ? Math.min(opacity, named(flight, seconds)) : 0,
  };
}

/**
 * How brightly a flight's path glows: it lights as the payload leaves and
 * fades shortly after it lands, so the reader sees which way data moved.
 */
export function glow(flight: Flight, seconds: number) {
  if (seconds <= flight.start) return 0;
  const rise = smooth(clamp01((seconds - flight.start) / 0.15));
  const fall = 1 - smooth(clamp01((seconds - flight.end) / 0.35));
  return Math.min(rise, fall);
}

const DIM = 0.45;
/** 0 while a broker runs, easing to 1 as it crashes. */
export const crashLevel = (broker: BrokerId, seconds: number) =>
  smooth(clamp01((seconds - CRASH[broker]) / 0.5));
/** 1 while listed in the ISR, easing to 0 as the broker is removed. */
export const syncLevel = (broker: BrokerId, seconds: number) =>
  1 - smooth(clamp01((seconds - DROP[broker]) / 0.4));

/**
 * How present a track is. Broker 0's replication tracks fade once it
 * crashes; Broker 1's open when it becomes leader; the producer's route to
 * Broker 1 opens once its metadata says so.
 */
export function trackPresence(track: TrackId, seconds: number) {
  const opened = (at: number) => smooth(clamp01((seconds - at) / 0.4));
  switch (track) {
    case "producer-0":
      return 1 - opened(flightById("metadata").end) * 0.75;
    case "producer-1":
      return opened(flightById("metadata").end);
    case "replica-0-1":
    case "replica-0-2":
      return 1 - crashLevel(0, seconds) * 0.7;
    case "replica-1-2":
      return opened(flightById("elect").end);
    case "controller-1":
      return 1;
  }
}

/**
 * A stored record or a copy: it launches from its source, lands exactly in
 * its slot, and dims with its broker. C never lands: it waits at the
 * leader's door, then fades as the rejection leaves.
 */
export function recordPose(flight: Flight, seconds: number) {
  const s = progress(flight, seconds);
  const p = flightPoint(flight, seconds);
  if (flight.id === "send-C") {
    const reject = progress(flightById("reject-C"), seconds);
    const fade = smooth(clamp01(reject / 0.6));
    return {
      point: p,
      visible: s > 0 && fade < 1,
      opacity: 1 - fade,
      refused: smooth(clamp01(reject / 0.25)),
      // C's name gives way at once to the refusal leaving from it.
      label: named(flight, seconds) * (1 - smooth(clamp01(reject / 0.2))),
    };
  }
  const host = flight.to.at === "slot" ? flight.to.broker : null;
  const dim = host === null ? 0 : crashLevel(host, seconds) * (1 - DIM);

  return {
    point: p,
    visible: s > 0,
    opacity: 1 - dim,
    refused: 0,
    label: named(flight, seconds) * (1 - dim * 0.6),
  };
}

export const RECORD_FLIGHTS = FLIGHTS.filter(
  (f) => f.kind === "record" || f.kind === "copy",
);
export const SIGNAL_FLIGHTS = FLIGHTS.filter(
  (f) =>
    f.kind === "fetch" ||
    f.kind === "ack" ||
    f.kind === "metadata" ||
    f.kind === "reject",
);

/**
 * The leader badge is one object: it sits on Broker 0, fades as Broker 0
 * crashes, then reappears at the controller and travels to Broker 1 as the
 * election itself.
 */
export function badgePose(seconds: number) {
  const elect = flightById("elect");
  if (seconds < elect.start) {
    return {
      point: badgePoint(0),
      opacity: 1 - smooth(clamp01((seconds - CRASH[0]) / 0.4)),
      electing: 0,
      named: 0,
    };
  }
  const s = progress(elect, seconds);
  return {
    point: flightPoint(elect, seconds),
    opacity: smooth(clamp01(s / 0.15)),
    // Control-coloured while the signal travels, settling into the badge.
    electing: 1 - smooth(clamp01((s - 0.8) / 0.2)),
    // Its name waits until it has left the controller's label behind.
    named: smooth(clamp01((s - 0.35) / 0.2)),
  };
}

/**
 * Writes pause while the producer's cached leader is down: 1 while its route
 * to Broker 0 is broken, easing back as it switches to Broker 1.
 */
export function routeBroken(seconds: number) {
  const fresh = 1 - trackPresence("producer-1", seconds);
  return crashLevel(0, seconds) * fresh;
}

const HEARTBEAT = { period: 1, travel: 0.8 };

/** Each live broker sends a heartbeat pulse to the controller every second. */
export function heartbeatPose(broker: BrokerId, seconds: number) {
  const phase = broker * 0.33;
  const k = Math.floor((seconds - phase) / HEARTBEAT.period);
  const emitted = phase + k * HEARTBEAT.period;
  const p = (seconds - emitted) / HEARTBEAT.travel;
  const alive = k >= 0 && emitted < CRASH[broker];
  const scale = alive && p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0;
  return {
    point: lerp(heartbeatFrom(broker), controllerPort(broker), clamp01(p)),
    scale,
  };
}
