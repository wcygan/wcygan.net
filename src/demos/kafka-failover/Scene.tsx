import { ProducerCube } from "~/demos/shared/ProducerCube";
import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Edges, Html, Line, OrbitControls } from "@react-three/drei";
import {
  Color,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type OrthographicCamera,
} from "three";
import {
  BROKERS,
  FLIGHTS,
  MIN_IN_SYNC,
  resultsAt,
  snapshot,
  flightById,
  RECORDS,
  type BrokerId,
  type Flight,
  type RecordId,
  type Snapshot,
  type TrackId,
} from "./model";
import {
  BROKER,
  BROKER_X,
  CONTROLLER,
  CONTROLLER_NAME,
  controllerPort,
  FLAG,
  flightPath,
  heartbeatFrom,
  NAME_Z,
  PAD,
  PRODUCER,
  READOUT,
  RECORD,
  TARGET,
  trackLine,
  type Point,
} from "./layout";
import {
  badgePose,
  crashLevel,
  glow,
  heartbeatPose,
  RECORD_FLIGHTS,
  recordPose,
  routeBroken,
  SIGNAL_FLIGHTS,
  signalPose,
  smooth,
  syncLevel,
  trackPresence,
} from "./motion";

interface Props {
  onReady: () => void;
  onUnavailable: () => void;
  /** Advance time while true; stop at `stopAt`. */
  running: boolean;
  stopAt: number;
  /** A new value restarts the story from 0. */
  resetKey: number;
  reduced: boolean;
  view: number;
  onStop: (seconds: number) => void;
  onChange: (snapshot: Snapshot) => void;
}

const INK = "#21201c";
const EDGE = "#56554e";
const CRASHED = "#f3d6db";
const FAILURE = "#c12e46";
const SUCCESS = "#187636";
const CONTROL = "#6a3fa0";
const QUIET = "#b9b7af";

/**
 * Each broker keeps one identity colour across its box, log edge, name,
 * in-sync pip, heartbeats, and the tracks it leads. failover.css repeats
 * these for text.
 */
const BROKER_COLOR: Record<BrokerId, string> = {
  0: "#d4682f",
  1: "#2f6fbf",
  2: "#23927f",
};
/** Records carry their own colours from producer to every replica. */
const RECORD_COLOR: Record<RecordId, string> = {
  A: "#f2b600",
  B: "#e05a9b",
  C: "#8fbf2f",
};

const tintOf = (hex: string, amount: number) =>
  new Color(hex).lerp(new Color("#ffffff"), amount);
const BODY: Record<BrokerId, Color> = {
  0: tintOf(BROKER_COLOR[0], 0.6),
  1: tintOf(BROKER_COLOR[1], 0.6),
  2: tintOf(BROKER_COLOR[2], 0.6),
};
const BODY_CRASHED = new Color(CRASHED);
const PAD_SYNC = new Color("#cfe6d2");
const PAD_SUSPECT = new Color("#f3e2b4");
const PAD_OUT = new Color("#e6e4de");

/** The colour a flight's path glows while its payload travels. */
function glowColor(flight: Flight) {
  switch (flight.kind) {
    case "record":
    case "copy":
      return RECORD_COLOR[flight.label as RecordId];
    case "fetch":
      return flight.from.at === "broker"
        ? BROKER_COLOR[flight.from.broker]
        : INK;
    case "ack":
      return SUCCESS;
    case "reject":
      return FAILURE;
    case "elect":
      return CONTROL;
    case "metadata":
      return INK;
  }
}

/** Replication tracks take their leader's colour; producer tracks stay quiet. */
const TRACKS: { id: TrackId; color: string }[] = [
  { id: "producer-0", color: QUIET },
  { id: "producer-1", color: QUIET },
  { id: "replica-0-1", color: BROKER_COLOR[0] },
  { id: "replica-0-2", color: BROKER_COLOR[0] },
  { id: "replica-1-2", color: BROKER_COLOR[1] },
];

function Label({
  position,
  children,
  tone = "plain",
}: {
  position: Point;
  children: ReactNode;
  tone?:
    | "plain"
    | "actor"
    | "record"
    | "signal"
    | "badge"
    | "readout"
    | "crash";
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-failover-label kafka-failover-label-${tone}`}
    >
      {children}
    </Html>
  );
}

function Camera({ view }: { view: number }) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<{
    target: { set: (...v: Point) => void };
    update: () => void;
  }>(null);
  // Narrow stages look down more steeply so the rows separate vertically.
  const compact = size.width < 520;
  const fitted = compact
    ? Math.min(size.width / 11.3, size.height / 7.4)
    : Math.min(size.width / 10.6, size.height / 6.8);
  useEffect(() => {
    const [x, y, z] = TARGET;
    if (compact) camera.position.set(x, y + 9, z + 5.6);
    else camera.position.set(x, y + 7.6, z + 7.2);
    camera.lookAt(x, y, z);
    controls.current?.target.set(x, y, z);
    controls.current?.update();
    invalidate();
  }, [camera, view, compact, invalidate]);
  useEffect(() => {
    const ortho = camera as OrthographicCamera;
    ortho.zoom = fitted;
    ortho.updateProjectionMatrix();
    invalidate();
  }, [camera, fitted, view, invalidate]);
  return (
    <OrbitControls
      ref={controls as never}
      target={TARGET}
      enablePan={false}
      enableDamping={false}
      minZoom={fitted * 0.7}
      maxZoom={fitted * 2.2}
      minPolarAngle={0.3}
      maxPolarAngle={1.3}
      minAzimuthAngle={-0.9}
      maxAzimuthAngle={0.9}
    />
  );
}

type BrokerRefs = {
  cross: HTMLSpanElement | null;
  body: MeshStandardMaterial | null;
  pad: MeshStandardMaterial | null;
  heartbeat: Mesh | null;
};

const ROLE_TEXT = {
  leader: "leader",
  follower: "follower",
  replica: "replica",
  crashed: "crashed",
};
const SYNC_TEXT = {
  "in sync": "in sync",
  suspect: "in sync?",
  "out of sync": "out of sync",
};

function Broker({
  id,
  row,
  refs,
}: {
  id: BrokerId;
  row: Snapshot["brokers"][number];
  refs: BrokerRefs;
}) {
  const x = BROKER_X[id];
  return (
    <group>
      <mesh position={[x, PAD.y, 0]}>
        <boxGeometry args={PAD.size} />
        <meshStandardMaterial
          ref={(node) => {
            refs.pad = node;
          }}
          color={PAD_SYNC}
          roughness={1}
        />
      </mesh>
      <mesh position={[x, BROKER.size[1] / 2, 0]}>
        <boxGeometry args={BROKER.size} />
        <meshStandardMaterial
          ref={(node) => {
            refs.body = node;
          }}
          color={BODY[id]}
          roughness={1}
        />
        <Edges color={BROKER_COLOR[id]} threshold={15} />
      </mesh>
      <Label
        // The back corner, where the leader flag stood: clear of every track.
        position={[
          x + BROKER.size[0] / 2 - 0.2,
          BROKER.size[1] + 0.3,
          -BROKER.size[2] / 2 + 0.2,
        ]}
        tone="crash"
      >
        <span
          ref={(node) => {
            refs.cross = node;
          }}
          style={{ opacity: 0 }}
        >
          ×
        </span>
      </Label>
      <Label position={[x, 0.02, NAME_Z]} tone="actor">
        <b data-broker={id}>Broker {id}</b>
        <span data-role={row.role}>{ROLE_TEXT[row.role]}</span>
        <span data-sync={row.sync}>{SYNC_TEXT[row.sync]}</span>
      </Label>
      {/* The link the controller hears this broker's heartbeats on. */}
      <Line
        points={[heartbeatFrom(id), controllerPort(id)]}
        color={row.role === "crashed" ? "#d9a3ad" : BROKER_COLOR[id]}
        transparent
        opacity={0.45}
        lineWidth={1}
        dashed
        dashSize={0.1}
        gapSize={0.08}
      />
      <mesh
        ref={(node) => {
          refs.heartbeat = node;
        }}
      >
        {/* Heartbeats stay small and gray so they never read as data. */}
        <sphereGeometry args={[0.05, 12, 12]} />
        <meshStandardMaterial color="#9f9d95" roughness={1} />
      </mesh>
    </group>
  );
}

type FlightRefs = {
  group: Group | null;
  material: MeshStandardMaterial | null;
  label: HTMLSpanElement | null;
};

function RecordMesh({ flight, refs }: { flight: Flight; refs: FlightRefs }) {
  const record = flight.label as RecordId;
  return (
    <group
      ref={(node) => {
        refs.group = node;
      }}
      visible={false}
    >
      <mesh>
        <boxGeometry args={RECORD} />
        <meshStandardMaterial
          ref={(node) => {
            refs.material = node;
          }}
          color={RECORD_COLOR[record]}
          roughness={1}
          transparent
        />
        <Edges color={EDGE} threshold={15} />
      </mesh>
      <Label position={[0, RECORD[1] / 2 + 0.2, 0]} tone="record">
        <span
          ref={(node) => {
            refs.label = node;
          }}
          style={{ opacity: 0 }}
        >
          {record}
        </span>
      </Label>
    </group>
  );
}

function SignalMesh({ flight, refs }: { flight: Flight; refs: FlightRefs }) {
  const color = glowColor(flight);
  const from = flight.from.at === "broker" ? flight.from.broker : undefined;
  return (
    <group
      ref={(node) => {
        refs.group = node;
      }}
      visible={false}
    >
      <mesh>
        <sphereGeometry args={[flight.label ? 0.13 : 0.09, 16, 16]} />
        <meshStandardMaterial
          ref={(node) => {
            refs.material = node;
          }}
          color={color}
          roughness={1}
          transparent
        />
      </mesh>
      {/* Producer-track signals name themselves below the chip, away from
          the logs above them; lane signals name themselves above. */}
      <Label
        position={[0, flight.track.startsWith("producer") ? -0.34 : 0.34, 0]}
        tone="signal"
      >
        <span
          data-kind={flight.kind}
          data-track={flight.track}
          data-broker={flight.kind === "fetch" ? from : undefined}
          ref={(node) => {
            refs.label = node;
          }}
          style={{ opacity: 0 }}
        >
          {flight.label}
        </span>
      </Label>
    </group>
  );
}

const emptyFlightRefs = (): FlightRefs => ({
  group: null,
  material: null,
  label: null,
});

const setLineOpacity = (line: unknown, opacity: number) => {
  const material = (
    line as { material?: { opacity: number; transparent: boolean } } | null
  )?.material;
  if (!material) return;
  material.transparent = true;
  material.opacity = opacity;
};

function World({
  running,
  stopAt,
  resetKey,
  reduced,
  view,
  onStop,
  onChange,
}: Props) {
  const invalidate = useThree((state) => state.invalidate);
  const seconds = useRef(reduced ? stopAt : 0);
  const stopped = useRef(-1);
  const reported = useRef("");
  const snap = useRef<Snapshot>(snapshot(reduced ? stopAt : 0));
  const brokers = useRef(
    Object.fromEntries(
      BROKERS.map((id) => [
        id,
        { cross: null, body: null, pad: null, heartbeat: null },
      ]),
    ) as unknown as Record<BrokerId, BrokerRefs>,
  );
  const records = useRef(RECORD_FLIGHTS.map(emptyFlightRefs));
  const signals = useRef(SIGNAL_FLIGHTS.map(emptyFlightRefs));
  const badge = useRef<Group>(null);
  const badgeLabel = useRef<HTMLSpanElement>(null);
  const pennant = useRef<MeshStandardMaterial>(null);
  const pole = useRef<Mesh>(null);
  const tracks = useRef<Record<string, unknown>>({});
  const glows = useRef<unknown[]>([]);
  const results = useRef<(HTMLElement | null)[]>([]);
  const pips = useRef<(HTMLSpanElement | null)[]>([]);
  const tint = useRef(new Color());

  useEffect(() => {
    seconds.current = 0;
    stopped.current = -1;
    invalidate();
  }, [resetKey, invalidate]);
  useEffect(() => {
    stopped.current = -1;
    invalidate();
  }, [stopAt, running, reduced, invalidate]);

  useFrame((_, delta) => {
    if (reduced) seconds.current = stopAt;
    else if (running && seconds.current < stopAt) {
      seconds.current = Math.min(
        stopAt,
        seconds.current + Math.min(delta, 0.05),
      );
    }
    const t = seconds.current;

    for (const id of BROKERS) {
      const refs = brokers.current[id];
      const crash = crashLevel(id, t);
      const sync = syncLevel(id, t);
      refs.body?.color.copy(BODY[id]).lerp(BODY_CRASHED, crash);
      if (refs.cross) refs.cross.style.opacity = String(crash);
      if (refs.pad) {
        // In sync → in sync? (crashed but still listed) → out of sync.
        tint.current.copy(PAD_SUSPECT).lerp(PAD_SYNC, 1 - crash);
        refs.pad.color.copy(PAD_OUT).lerp(tint.current, sync);
      }
      if (refs.heartbeat) {
        const beat = heartbeatPose(id, t);
        refs.heartbeat.visible = beat.scale > 0.01;
        refs.heartbeat.position.set(...beat.point);
        refs.heartbeat.scale.setScalar(Math.max(beat.scale, 0.01));
      }
      const pip = pips.current[id];
      if (pip) {
        pip.style.setProperty("--sync", String(sync));
        pip.style.setProperty("--crash", String(crash));
      }
    }

    RECORD_FLIGHTS.forEach((flight, i) => {
      const refs = records.current[i];
      const pose = recordPose(flight, t);
      if (refs.group) {
        refs.group.visible = pose.visible;
        refs.group.position.set(...pose.point);
      }
      if (refs.material) {
        refs.material.opacity = pose.opacity;
        refs.material.color
          .set(RECORD_COLOR[flight.label as RecordId])
          .lerp(tint.current.set(FAILURE), pose.refused * 0.6);
      }
      if (refs.label) refs.label.style.opacity = String(pose.label);
    });

    SIGNAL_FLIGHTS.forEach((flight, i) => {
      const refs = signals.current[i];
      const pose = signalPose(flight, t);
      if (refs.group) {
        refs.group.visible = pose.opacity > 0.01;
        refs.group.position.set(...pose.point);
      }
      if (refs.material) refs.material.opacity = pose.opacity;
      if (refs.label) refs.label.style.opacity = String(pose.label);
    });

    const leader = badgePose(t);
    badge.current?.position.set(...leader.point);
    if (pennant.current) {
      pennant.current.opacity = leader.opacity;
      pennant.current.color
        .set(INK)
        .lerp(tint.current.set(CONTROL), leader.electing);
    }
    if (pole.current) {
      // The pole grows in as the election lands; in flight it is a token.
      pole.current.scale.y = Math.max(0.001, 1 - leader.electing);
      (pole.current.material as MeshStandardMaterial).opacity = leader.opacity;
    }
    if (badgeLabel.current) {
      // Named only while the election travels; the broker's label says leader.
      badgeLabel.current.style.opacity = String(
        leader.opacity * leader.electing * leader.named,
      );
    }

    for (const { id } of TRACKS) {
      setLineOpacity(tracks.current[id], 0.85 * trackPresence(id, t));
    }
    // The producer's route to a crashed leader turns red until it switches.
    const route = (
      tracks.current["producer-0"] as {
        material?: { color: Color };
      } | null
    )?.material;
    route?.color.set(QUIET).lerp(tint.current.set(FAILURE), routeBroken(t));
    FLIGHTS.forEach((flight, i) => {
      setLineOpacity(glows.current[i], glow(flight, t));
    });

    const outcomes = resultsAt(t);
    RECORDS.forEach((record, i) => {
      const chip = results.current[i];
      if (!chip) return;
      const flight = flightById(record === "C" ? "reject-C" : `ack-${record}`);
      const shown = outcomes.some((r) => r.record === record)
        ? smooth(Math.min(1, (t - flight.end) / 0.3))
        : 0;
      chip.style.opacity = String(shown);
    });

    const next = snapshot(t);
    const key = JSON.stringify(next);
    if (key !== reported.current) {
      reported.current = key;
      snap.current = next;
      onChange(next);
    }

    if (t >= stopAt - 1e-9) {
      if (stopped.current !== stopAt) {
        stopped.current = stopAt;
        onStop(t);
      }
    } else if (running) {
      invalidate();
    }
  });

  const s = snap.current;

  return (
    <>
      <Camera view={view} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[-3, 8, 6]} intensity={1.9} />

      {/* Producer, its cached route to P0's leader, and its outcomes. */}
      <ProducerCube
        position={[PRODUCER.x, PRODUCER.y, 0]}
        size={PRODUCER.size}
      />
      {/* Outcomes join the producer's label, so they never collide with it. */}
      <Label position={[PRODUCER.x, 0.02, NAME_Z + 0.15]} tone="actor">
        Producer
        <span>acks=all</span>
        <span className="kafka-failover-results">
          {RECORDS.map((record, i) => {
            const ok = record !== "C";
            return (
              <em
                key={record}
                data-ok={ok}
                ref={(node) => {
                  results.current[i] = node;
                }}
                style={{ opacity: 0 }}
              >
                {record} {ok ? "✓" : "✗"}
              </em>
            );
          })}
        </span>
      </Label>
      {/* Quiet, persistent tracks: every path data or control can take. */}
      {TRACKS.map(({ id, color }) => (
        <Line
          key={id}
          ref={(node) => {
            tracks.current[id] = node;
          }}
          points={trackLine(id)}
          color={color}
          lineWidth={1.5}
          dashed
          dashSize={0.12}
          gapSize={0.08}
          transparent
          opacity={0}
        />
      ))}
      {/* Each payload lights its own path while it travels. */}
      {FLIGHTS.map((flight, i) => (
        <Line
          key={`glow-${flight.id}`}
          ref={(node) => {
            glows.current[i] = node;
          }}
          points={flightPath(flight)}
          color={glowColor(flight)}
          lineWidth={3}
          transparent
          opacity={0}
        />
      ))}
      {/* The KRaft controller manages metadata and elections. */}
      <mesh position={[CONTROLLER.x, CONTROLLER.y, CONTROLLER.z]}>
        <boxGeometry args={CONTROLLER.size} />
        <meshStandardMaterial color="#ece4f6" roughness={1} />
        <Edges color={CONTROL} threshold={15} />
      </mesh>
      <Label position={CONTROLLER_NAME} tone="actor">
        <b data-control>Controller</b>
        <span>KRaft</span>
      </Label>

      {BROKERS.map((id) => (
        <Broker
          key={id}
          id={id}
          row={s.brokers[id]}
          refs={brokers.current[id]}
        />
      ))}

      {RECORD_FLIGHTS.map((flight, i) => (
        <RecordMesh key={flight.id} flight={flight} refs={records.current[i]} />
      ))}
      {SIGNAL_FLIGHTS.map((flight, i) => (
        <SignalMesh key={flight.id} flight={flight} refs={signals.current[i]} />
      ))}

      {/* P0's leader flag. The election is this same flag in flight. */}
      <group ref={badge}>
        <mesh ref={pole} position={[0, -FLAG.pole / 2, 0]}>
          <boxGeometry args={[0.035, FLAG.pole, 0.035]} />
          <meshStandardMaterial color={INK} roughness={1} transparent />
        </mesh>
        <mesh position={[FLAG.pennant[0] / 2, -FLAG.pennant[1] / 2, 0]}>
          <boxGeometry args={FLAG.pennant} />
          <meshStandardMaterial
            ref={pennant}
            color={INK}
            roughness={1}
            transparent
          />
        </mesh>
        <Label position={[0.2, 0.32, 0]} tone="badge">
          <span ref={badgeLabel} style={{ opacity: 0 }}>
            leader
          </span>
        </Label>
      </group>

      {/* Nearest the camera: how many replicas are in sync, against the minimum. */}
      <Label position={READOUT} tone="readout">
        <span className="kafka-failover-pips">
          {BROKERS.map((id) => (
            <i
              key={id}
              data-broker={id}
              ref={(node) => {
                pips.current[id] = node;
              }}
            >
              B{id}
            </i>
          ))}
        </span>
        <b data-low={s.isr < MIN_IN_SYNC}>
          {s.isr} in sync · min {MIN_IN_SYNC}
        </b>
      </Label>
    </>
  );
}

export default function KafkaFailoverScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-replication-failover"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [0, 6, 9], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow each broker in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
