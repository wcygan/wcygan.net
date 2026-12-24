import { describe, expect, it } from "vitest";
import {
  BROKERS,
  CRASH,
  DROP,
  END,
  FLIGHTS,
  flightById,
  isr,
  type TrackId,
} from "./model";
import { doorstep, flightPath, slotPoint, trackLine } from "./layout";
import {
  badgePose,
  crashLevel,
  glow,
  heartbeatPose,
  pointAlong,
  RECORD_FLIGHTS,
  recordPose,
  routeBroken,
  SIGNAL_FLIGHTS,
  signalPose,
  syncLevel,
  trackPresence,
} from "./motion";

const FRAME = 1 / 120;
const frames = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);
const distance = (a: number[], b: number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const TRACKS: TrackId[] = [
  "producer-0",
  "producer-1",
  "replica-0-1",
  "replica-0-2",
  "replica-1-2",
  "controller-1",
];

/** Distance from a point to the nearest segment of a polyline. */
function offTrack(p: number[], line: number[][]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    const t = len2
      ? Math.max(
          0,
          Math.min(
            1,
            ((p[0] - a[0]) * ab[0] +
              (p[1] - a[1]) * ab[1] +
              (p[2] - a[2]) * ab[2]) /
              len2,
          ),
        )
      : 0;
    best = Math.min(
      best,
      distance(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]),
    );
  }
  return best;
}

describe("Replication and failover motion", () => {
  it("moves every visible object without a jump between frames", () => {
    let previous = frames[0];
    for (const t of frames.slice(1)) {
      for (const flight of RECORD_FLIGHTS) {
        const a = recordPose(flight, previous);
        const b = recordPose(flight, t);
        if (a.visible && b.visible) {
          expect(distance(a.point, b.point)).toBeLessThan(0.12);
        }
        expect(Math.abs(a.opacity - b.opacity)).toBeLessThan(0.08);
        expect(Math.abs(a.label - b.label)).toBeLessThan(0.08);
      }
      for (const flight of SIGNAL_FLIGHTS) {
        const a = signalPose(flight, previous);
        const b = signalPose(flight, t);
        expect(Math.abs(a.opacity - b.opacity)).toBeLessThan(0.12);
        if (a.opacity > 0 && b.opacity > 0) {
          expect(distance(a.point, b.point)).toBeLessThan(0.12);
        }
      }
      const a = badgePose(previous);
      const b = badgePose(t);
      expect(Math.abs(a.opacity - b.opacity)).toBeLessThan(0.1);
      // Colour and position only matter while the badge can be seen.
      if (a.opacity > 0.01 && b.opacity > 0.01) {
        expect(Math.abs(a.electing - b.electing)).toBeLessThan(0.1);
        expect(distance(a.point, b.point)).toBeLessThan(0.12);
      }
      expect(Math.abs(routeBroken(t) - routeBroken(previous))).toBeLessThan(
        0.05,
      );
      for (const flight of FLIGHTS) {
        expect(Math.abs(glow(flight, t) - glow(flight, previous))).toBeLessThan(
          0.12,
        );
      }
      for (const track of TRACKS) {
        expect(
          Math.abs(trackPresence(track, t) - trackPresence(track, previous)),
        ).toBeLessThan(0.05);
      }
      for (const id of BROKERS) {
        expect(
          Math.abs(crashLevel(id, t) - crashLevel(id, previous)),
        ).toBeLessThan(0.05);
        expect(
          Math.abs(syncLevel(id, t) - syncLevel(id, previous)),
        ).toBeLessThan(0.05);
        const ha = heartbeatPose(id, previous);
        const hb = heartbeatPose(id, t);
        expect(Math.abs(ha.scale - hb.scale)).toBeLessThan(0.05);
        if (ha.scale > 0.05 && hb.scale > 0.05) {
          expect(distance(ha.point, hb.point)).toBeLessThan(0.12);
        }
      }
      previous = t;
    }
  });

  it("walks a polyline by distance", () => {
    const line: [number, number, number][] = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 3, 0],
    ];
    expect(pointAlong(line, 0)).toEqual([0, 0, 0]);
    expect(pointAlong(line, 0.25)).toEqual([1, 0, 0]);
    expect(pointAlong(line, 1)).toEqual([1, 3, 0]);
  });

  it("rides each payload along its own track", () => {
    for (const flight of FLIGHTS) {
      if (flight.kind === "copy" || flight.kind === "record") continue;
      const line = trackLine(flight.track);
      for (let s = 0.1; s < 1; s += 0.1) {
        const t = flight.start + (flight.end - flight.start) * s;
        const p = signalPose(flight, t).point;
        // Signals ride the track; replies may start a step off it, at the
        // leader's log or the waiting write.
        const tolerance = flight.kind === "fetch" ? 1e-9 : 0.9;
        expect(offTrack(p, line)).toBeLessThanOrEqual(tolerance);
      }
    }
    // Copies travel the replication lane between their slots' risers.
    for (const flight of RECORD_FLIGHTS.filter((f) => f.kind === "copy")) {
      const path = flightPath(flight);
      const lane = trackLine(flight.track);
      expect(path[1][1]).toBe(lane[1][1]);
      expect(path[2][1]).toBe(lane[2][1]);
    }
  });

  it("acknowledges only after every in-sync follower's copy has landed", () => {
    for (const id of ["ack-A", "ack-B"]) {
      const ack = flightById(id);
      const record = ack.label.slice(-1);
      const copies = RECORD_FLIGHTS.filter(
        (f) => f.kind === "copy" && f.label === record,
      );
      const followers = isr(ack.start).filter(
        (b) => !(ack.from.at === "broker" && ack.from.broker === b),
      );
      expect(followers.length).toBeGreaterThan(0);
      for (const follower of followers) {
        const copy = copies.find(
          (f) => f.to.at === "slot" && f.to.broker === follower,
        );
        expect(copy).toBeDefined();
        expect(copy!.end).toBeLessThanOrEqual(ack.start);
      }
    }
  });

  it("lands every stored record exactly in its slot", () => {
    for (const flight of RECORD_FLIGHTS) {
      if (flight.to.at !== "slot") continue;
      const rest = recordPose(flight, END).point;
      const expected = slotPoint(flight.to.broker, flight.to.record);
      expect(distance(rest, expected)).toBeLessThan(1e-9);
    }
  });

  it("starts a copy at the leader's stored record, which stays put", () => {
    for (const flight of RECORD_FLIGHTS.filter((f) => f.kind === "copy")) {
      if (flight.from.at !== "slot") throw new Error("copy without source");
      const start = recordPose(flight, flight.start).point;
      expect(
        distance(start, slotPoint(flight.from.broker, flight.from.record)),
      ).toBeLessThan(1e-9);
    }
  });

  it("holds C at the leader's door, then fades it as the rejection leaves", () => {
    const send = flightById("send-C");
    const reject = flightById("reject-C");
    expect(
      distance(recordPose(send, send.end).point, doorstep(1)),
    ).toBeLessThan(1e-9);
    expect(recordPose(send, reject.start).opacity).toBe(1);
    expect(recordPose(send, END).visible).toBe(false);
  });

  it("moves the leader badge from Broker 0 to Broker 1 only through the election", () => {
    expect(badgePose(1).opacity).toBe(1);
    expect(badgePose(CRASH[0] + 0.5).opacity).toBe(0);
    expect(badgePose(flightById("elect").start).opacity).toBe(0);
    expect(badgePose(END).opacity).toBe(1);
    expect(badgePose(END).electing).toBe(0);
  });

  it("keeps something moving until the story ends", () => {
    const flights = FLIGHTS.map((f) => [f.start, f.end] as const);
    // A broker crashing and being marked out of sync are visible motion.
    const transitions = BROKERS.flatMap((id) =>
      Number.isFinite(CRASH[id])
        ? [
            [CRASH[id], CRASH[id] + 0.5] as const,
            [DROP[id], DROP[id] + 0.4] as const,
          ]
        : [],
    );
    const busy = [...flights, ...transitions].sort((a, b) => a[0] - b[0]);
    let reached = 0;
    for (const [start, end] of busy) {
      expect(start - reached).toBeLessThan(0.6);
      reached = Math.max(reached, end);
    }
  });

  it("stops heartbeats from a broker once it crashes", () => {
    for (const id of [0, 2] as const) {
      for (let t = CRASH[id] + 0.8; t < END; t += 0.05) {
        expect(heartbeatPose(id, t).scale).toBe(0);
      }
    }
  });
});
