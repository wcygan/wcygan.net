import {
  SLOT_OF,
  type BrokerId,
  type Endpoint,
  type Flight,
  type RecordId,
  type TrackId,
} from "./model";

export type Point = [number, number, number];

/** Brokers stand in a row; the producer is on the left. */
export const BROKER_X: Record<BrokerId, number> = { 0: -2.05, 1: 0.6, 2: 3.25 };
export const BROKER = { size: [2.05, 0.55, 1.3] as Point };
export const BROKER_TOP = BROKER.size[1];
/** The ISR pad each broker stands on; its colour is the broker's ISR state. */
export const PAD = { size: [2.35, 0.08, 1.7] as Point, y: -0.04 };

export const RECORD: Point = [0.46, 0.42, 0.66];
export const RECORD_Y = BROKER_TOP + RECORD[1] / 2;
const SLOT_DX = [-0.56, 0, 0.56];
export const slotPoint = (broker: BrokerId, record: RecordId): Point => [
  BROKER_X[broker] + SLOT_DX[SLOT_OF[record]],
  RECORD_Y,
  0,
];

export const PRODUCER = {
  x: -4.85,
  y: 0.45,
  size: [1, 0.9, 1] as Point,
};
/** Where flights leave and reach the producer: its right face. */
export const PRODUCER_PORT: Point = [PRODUCER.x + 0.6, 0.8, 0.35];

/** The KRaft controller sits behind the brokers. */
export const CONTROLLER = {
  x: BROKER_X[1],
  y: 0.4,
  z: -3.3,
  size: [1.7, 0.8, 0.9] as Point,
};
/**
 * Controller links meet its bottom front edge, one point per broker, so they
 * never cross its name, which sits above the box.
 */
export const controllerPort = (broker: BrokerId): Point => [
  CONTROLLER.x + (broker - 1) * 0.55,
  CONTROLLER.y - CONTROLLER.size[1] / 2 + 0.02,
  CONTROLLER.z + CONTROLLER.size[2] / 2,
];
export const CONTROLLER_NAME: Point = [
  CONTROLLER.x,
  CONTROLLER.y + CONTROLLER.size[1] / 2 + 0.35,
  CONTROLLER.z - CONTROLLER.size[2] / 2 - 0.35,
];

/**
 * Producer tracks run in front of the logs, so a write to Broker 1 never
 * crosses Broker 0's records. A write waits at the leader's door, directly in
 * front of its log, then turns straight back into its slot.
 */
const FRONT_Z = 0.95;
export const doorstep = (broker: BrokerId): Point => [
  BROKER_X[broker],
  RECORD_Y + 0.5,
  FRONT_Z,
];

/**
 * Replication tracks run above the logs on their own lanes: Broker 0 to
 * Broker 2 passes over Broker 1, so it rides a higher lane.
 */
export const LANE_Y: Record<"near" | "far", number> = { near: 1.75, far: 2.35 };
const REPLICA_LANE: Record<
  "replica-0-1" | "replica-0-2" | "replica-1-2",
  { from: BrokerId; to: BrokerId; y: number }
> = {
  "replica-0-1": { from: 0, to: 1, y: LANE_Y.near },
  "replica-0-2": { from: 0, to: 2, y: LANE_Y.far },
  "replica-1-2": { from: 1, to: 2, y: LANE_Y.near },
};
/** Where a lane meets a broker: straight above its log. */
const laneEnd = (broker: BrokerId, y: number): Point => [
  BROKER_X[broker],
  y,
  0,
];
const LOG_TOP = RECORD_Y + RECORD[1] / 2 + 0.05;

/** The leader flag stands on the broker's back corner, clear of its log. */
export const FLAG = { pole: 0.62, pennant: [0.34, 0.2, 0.03] as Point };
export const badgePoint = (broker: BrokerId): Point => [
  BROKER_X[broker] + BROKER.size[0] / 2 - 0.2,
  BROKER_TOP + FLAG.pole,
  -BROKER.size[2] / 2 + 0.2,
];
/** Heartbeats leave from a broker's back edge toward the controller. */
export const heartbeatFrom = (broker: BrokerId): Point => [
  BROKER_X[broker],
  0.35,
  -BROKER.size[2] / 2,
];

/** The quiet, persistent line each track draws. */
export function trackLine(track: TrackId): Point[] {
  switch (track) {
    case "producer-0":
      return [PRODUCER_PORT, doorstep(0), [BROKER_X[0], LOG_TOP, 0]];
    case "producer-1":
      return [PRODUCER_PORT, doorstep(1), [BROKER_X[1], LOG_TOP, 0]];
    case "controller-1":
      return [controllerPort(1), badgePoint(1)];
    default: {
      const lane = REPLICA_LANE[track];
      return [
        [BROKER_X[lane.from], LOG_TOP, 0],
        laneEnd(lane.from, lane.y),
        laneEnd(lane.to, lane.y),
        [BROKER_X[lane.to], LOG_TOP, 0],
      ];
    }
  }
}

/** Records start inside the producer, hidden by its box. */
const PRODUCER_INSIDE: Point = [PRODUCER.x, PRODUCER.y, 0];
const above = ([x, y, z]: Point, dy: number): Point => [x, y + dy, z];

/**
 * The polyline a flight rides, end to end. Records and copies end exactly in
 * their slots; signals ride their track between its ends.
 */
export function flightPath(flight: Flight): Point[] {
  const { from, to } = flight;
  switch (flight.track) {
    case "producer-0":
    case "producer-1": {
      const broker: BrokerId = flight.track === "producer-0" ? 0 : 1;
      const door = doorstep(broker);
      if (flight.kind === "record") {
        const end: Point =
          to.at === "slot" ? slotPoint(to.broker, to.record) : door;
        return to.at === "slot"
          ? [PRODUCER_INSIDE, PRODUCER_PORT, door, end]
          : [PRODUCER_INSIDE, PRODUCER_PORT, door];
      }
      // Replies leave from the leader's door, just above where writes wait,
      // so they never start on top of a stored record's name.
      return [above(door, 0.2), door, PRODUCER_PORT];
    }
    case "controller-1":
      return [controllerPort(1), badgePoint(1)];
    default: {
      const lane = REPLICA_LANE[flight.track];
      if (flight.kind === "copy" && from.at === "slot" && to.at === "slot") {
        const a = slotPoint(from.broker, from.record);
        const b = slotPoint(to.broker, to.record);
        return [a, [a[0], lane.y, 0], [b[0], lane.y, 0], b];
      }
      // A fetch pulse travels the lane from follower to leader.
      const follower = endpointBroker(from);
      const leader = endpointBroker(to);
      return [laneEnd(follower, lane.y), laneEnd(leader, lane.y)];
    }
  }
}

function endpointBroker(endpoint: Endpoint): BrokerId {
  if (endpoint.at === "broker" || endpoint.at === "slot")
    return endpoint.broker;
  throw new Error("Replication flights run between brokers");
}

/** Names and roles sit on the pad in front of each broker. */
export const NAME_Z = BROKER.size[2] / 2 + 0.42;
/** The in-sync readout is nearest the starting camera. */
export const READOUT: Point = [BROKER_X[1], -0.05, 2.75];

export const TARGET: Point = [-0.75, 0.45, -0.75];
