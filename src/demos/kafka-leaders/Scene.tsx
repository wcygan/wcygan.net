import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { ProducerCube } from "~/demos/shared/ProducerCube";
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
  BOOTSTRAP,
  BROKER_COLOR,
  BROKERS,
  keyColor,
  landedOn,
  latestLaunch,
  LEADER_OF_PARTITION,
  PARTITIONS,
  phaseAt,
  RECORDS,
  shortKey,
} from "./model";
import {
  BROKER_BOX,
  BROKER_LABEL_X,
  brokerZ,
  CACHE,
  LOG,
  PAYLOAD,
  PLATFORM,
  PRODUCER,
  RECORD,
  ROUTE_JUNCTION_X,
  SLAB_TOP,
  slotX,
  TARGET,
  type Point,
} from "./layout";
import {
  cacheLookup,
  cacheRow,
  recordPose,
  requestPose,
  responsePose,
} from "./motion";

export type LeadersReadout = {
  phase: number;
  counts: number[];
  cached: boolean;
  latest: number;
};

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
  onChange: (readout: LeadersReadout) => void;
}

const EDGE = "#56554e";
const PLATE = "#ebe9e3";
const STAGE = "#f7f6f3";

/** A broker's color blended toward the stage, for its platform and log. */
const tint = (hex: string, amount: number) =>
  `#${new Color(STAGE).lerp(new Color(hex), amount).getHexString()}`;
/** A darker shade for edges, so a colored box keeps a crisp outline. */
const shade = (hex: string) =>
  `#${new Color(hex).multiplyScalar(0.62).getHexString()}`;

function Label({
  position,
  children,
  tone = "plain",
  broker,
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "actor" | "broker" | "cache" | "payload" | "record";
  broker?: number;
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-leaders-label kafka-leaders-label-${tone}`}
    >
      {broker === undefined ? (
        children
      ) : (
        <div data-broker={broker}>{children}</div>
      )}
    </Html>
  );
}

function Box({
  position,
  size,
  color,
  edges = EDGE,
}: {
  position: Point;
  size: Point;
  color: string;
  edges?: string | null;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={1} />
      {edges && <Edges color={edges} threshold={15} />}
    </mesh>
  );
}

function Camera({ view }: { view: number }) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<{
    target: { set: (...v: Point) => void };
    update: () => void;
  }>(null);
  // Narrow stages look down more steeply so the broker rows separate.
  const compact = size.width < 520;
  // Fit the whole cluster with room for every label inside the stage.
  const fitted = compact
    ? Math.min(size.width / 9.3, size.height / 7)
    : Math.min(size.width / 10.6, size.height / 7.2);
  useEffect(() => {
    const [x, y, z] = TARGET;
    if (compact) camera.position.set(x + 0.4, 9, z + 6);
    else camera.position.set(x + 1.6, 6.8, z + 7.8);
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
      minPolarAngle={0.12}
      maxPolarAngle={1.3}
      minAzimuthAngle={-1}
      maxAzimuthAngle={1}
    />
  );
}

function fade(mesh: Mesh | null, opacity: number) {
  if (!mesh) return;
  mesh.visible = opacity > 0.001;
  const material = mesh.material as MeshStandardMaterial;
  material.opacity = opacity;
}

function Producer() {
  return (
    <ProducerCube
      position={[PRODUCER.x, PRODUCER.y, PRODUCER.z]}
      size={PRODUCER.size}
      edge={EDGE}
    />
  );
}

function Broker({ broker }: { broker: (typeof BROKERS)[number] }) {
  const z = brokerZ(broker);
  const partition = LEADER_OF_PARTITION.indexOf(broker);
  const color = BROKER_COLOR[broker];
  // Brokers are colored places: a tinted platform and a solid box. Records
  // stay solid blocks in their key colors on top.
  return (
    <group>
      <Box
        position={[(PLATFORM.left + PLATFORM.right) / 2, SLAB_TOP - 0.12, z]}
        size={[PLATFORM.right - PLATFORM.left, 0.16, PLATFORM.depth]}
        color={tint(color, 0.14)}
        edges={tint(color, 0.55)}
      />
      <Box
        position={[(LOG.left + LOG.right) / 2, SLAB_TOP - 0.03, z]}
        size={[LOG.right - LOG.left, 0.06, LOG.depth]}
        color={tint(color, 0.3)}
        edges={tint(color, 0.75)}
      />
      <Box
        position={[BROKER_BOX.x, BROKER_BOX.size[1] / 2 + SLAB_TOP - 0.04, z]}
        size={BROKER_BOX.size}
        color={color}
        edges={shade(color)}
      />
      <Label
        position={[BROKER_LABEL_X, SLAB_TOP, z]}
        tone="broker"
        broker={broker}
      >
        <b>Broker {broker}</b>
        <span>leads P{partition}</span>
        {broker === BOOTSTRAP && <i>bootstrap</i>}
      </Label>
    </group>
  );
}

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
  const records = useRef<(Group | null)[]>([]);
  const recordLabels = useRef<(HTMLSpanElement | null)[]>([]);
  const request = useRef<Group>(null);
  const requestMesh = useRef<Mesh>(null);
  const requestLabel = useRef<HTMLSpanElement>(null);
  const response = useRef<Group>(null);
  const responseMesh = useRef<Mesh>(null);
  const responseLabel = useRef<HTMLSpanElement>(null);
  const rows = useRef<(HTMLSpanElement | null)[]>([]);
  const empty = useRef<HTMLSpanElement>(null);
  const now = useRef<HTMLSpanElement>(null);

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
    // Reduced motion jumps straight to each stop; otherwise time advances.
    if (reduced) seconds.current = stopAt;
    else if (running && seconds.current < stopAt) {
      seconds.current = Math.min(
        stopAt,
        seconds.current + Math.min(delta, 0.05),
      );
    }
    const t = seconds.current;

    for (const record of RECORDS) {
      const group = records.current[record.index];
      if (!group) continue;
      const pose = recordPose(record, t);
      group.visible = pose.visible;
      group.position.set(pose.x, pose.y, pose.z);
      const label = recordLabels.current[record.index];
      if (label) label.style.opacity = String(pose.label);
    }

    const ask = requestPose(t);
    request.current?.position.set(ask.x, ask.y, ask.z);
    fade(requestMesh.current, ask.opacity);
    if (requestLabel.current) {
      requestLabel.current.style.opacity = String(ask.label);
    }
    const reply = responsePose(t);
    response.current?.position.set(reply.x, reply.y, reply.z);
    fade(responseMesh.current, reply.opacity);
    if (responseLabel.current) {
      responseLabel.current.style.opacity = String(reply.label);
    }

    let filled = 0;
    for (let p = 0; p < PARTITIONS; p++) {
      const row = rows.current[p];
      const shown = cacheRow(p, t);
      filled = Math.max(filled, shown);
      if (!row) continue;
      row.style.opacity = String(shown);
      row.style.setProperty("--lookup", String(cacheLookup(p, t)));
    }
    if (empty.current) empty.current.style.opacity = String(1 - filled);

    const latest = latestLaunch(t);
    if (now.current) {
      now.current.textContent = latest
        ? `${shortKey(latest.key)} → P${latest.partition} → B${latest.broker}`
        : "hash(key)";
    }

    const readout: LeadersReadout = {
      phase: phaseAt(t),
      counts: BROKERS.map((b) => landedOn(b, t)),
      cached: cacheRow(PARTITIONS - 1, t) >= 1,
      latest: latest?.index ?? -1,
    };
    const key = JSON.stringify(readout);
    if (key !== reported.current) {
      reported.current = key;
      onChange(readout);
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

  return (
    <>
      <Camera view={view} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[-3, 8, 6]} intensity={1.9} />

      {/* Routes from the producer to each broker: one hop, no relay. */}
      {BROKERS.map((broker) => (
        <Line
          key={broker}
          points={[
            [PRODUCER.x + PRODUCER.size[0] / 2, 0.02, PRODUCER.z],
            [ROUTE_JUNCTION_X, 0.02, PRODUCER.z],
            [ROUTE_JUNCTION_X, 0.02, brokerZ(broker)],
            [BROKER_BOX.x - BROKER_BOX.size[0] / 2, 0.02, brokerZ(broker)],
          ]}
          color={tint(BROKER_COLOR[broker], 0.7)}
          lineWidth={1.4}
          dashed
          dashSize={0.1}
          gapSize={0.08}
        />
      ))}

      <Producer />
      {/* High enough that records arcing out of the producer pass beneath. */}
      <Label
        position={[PRODUCER.x, PRODUCER.y + PRODUCER.size[1] / 2 + 1.35, 0]}
        tone="actor"
      >
        <b>Producer</b>
        <span ref={now}>hash(key)</span>
      </Label>

      {/* The leader cache: filled from Broker 0's reply, read on every send. */}
      <Box
        position={[CACHE.x, SLAB_TOP - 0.03, CACHE.z]}
        size={CACHE.size}
        color={PLATE}
        edges="#bdbbb3"
      />
      <Label position={[CACHE.x, SLAB_TOP, CACHE.z]} tone="cache">
        <b>Leader cache</b>
        <span className="kafka-leaders-cache-rows">
          {LEADER_OF_PARTITION.map((broker, partition) => (
            <span
              key={partition}
              className="kafka-leaders-cache-row"
              data-broker={broker}
              ref={(node) => {
                rows.current[partition] = node;
              }}
              style={{ opacity: 0 }}
            >
              P{partition} → <span className="kafka-leaders-long">Broker </span>
              <span className="kafka-leaders-short">B</span>
              {broker}
            </span>
          ))}
          <span className="kafka-leaders-cache-empty" ref={empty}>
            empty
          </span>
        </span>
      </Label>

      {BROKERS.map((broker) => (
        <Broker key={broker} broker={broker} />
      ))}

      {/* One mesh per record for its whole life: no swaps, no pops. */}
      {RECORDS.map((record) => (
        <group
          key={record.index}
          ref={(node) => {
            records.current[record.index] = node;
          }}
          visible={false}
          position={[PRODUCER.x, PRODUCER.y, PRODUCER.z]}
        >
          <Box
            position={[0, 0, 0]}
            size={RECORD}
            color={keyColor(record.key)}
          />
          <Label position={[0, RECORD[1] / 2 + 0.16, 0]} tone="record">
            <span
              ref={(node) => {
                recordLabels.current[record.index] = node;
              }}
              style={{ opacity: 0 }}
            >
              {shortKey(record.key)}
            </span>
          </Label>
        </group>
      ))}

      <group ref={request}>
        <mesh ref={requestMesh} visible={false}>
          <boxGeometry args={PAYLOAD} />
          <meshStandardMaterial
            color={BROKER_COLOR[BOOTSTRAP]}
            roughness={1}
            transparent
          />
        </mesh>
        <Label position={[0, 0.32, 0]} tone="payload" broker={BOOTSTRAP}>
          <span ref={requestLabel} style={{ opacity: 0 }}>
            metadata?
          </span>
        </Label>
      </group>
      <group ref={response}>
        <mesh ref={responseMesh} visible={false}>
          <boxGeometry args={PAYLOAD} />
          <meshStandardMaterial
            color={BROKER_COLOR[BOOTSTRAP]}
            roughness={1}
            transparent
          />
        </mesh>
        <Label position={[0, 0.32, 0]} tone="payload" broker={BOOTSTRAP}>
          <span ref={responseLabel} style={{ opacity: 0 }}>
            leaders
          </span>
        </Label>
      </group>
    </>
  );
}

export default function KafkaLeadersScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-partition-leaders"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [0.6, 6.8, 8], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. The table lists each broker's records.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
