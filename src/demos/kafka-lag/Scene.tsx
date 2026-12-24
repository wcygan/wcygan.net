import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { ProducerCube } from "~/demos/shared/ProducerCube";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Edges, Html, Line, OrbitControls } from "@react-three/drei";
import type {
  Group,
  InstancedBufferGeometry,
  Mesh,
  OrthographicCamera,
} from "three";
import { recordColor } from "~/demos/kafka-retained/model";
import {
  END,
  landed,
  lag,
  logEnd,
  phaseAt,
  PHASES,
  position,
  TOTAL,
} from "./model";
import {
  CHART,
  chartX,
  chartY,
  CONSUMER,
  edgeX,
  LANE_DEPTH,
  LANE_TOP,
  LANE_Z,
  LOG_DEPTH,
  LOG_LEFT,
  LOG_RIGHT,
  LOG_WIDTH,
  PRODUCER,
  RECORD,
  slotX,
  SLAB_TOP,
  TARGET,
  type Point,
} from "./layout";
import {
  bars,
  CHART_SAMPLES,
  chartHead,
  chartSegments,
  consumerX,
  producerX,
  recordPose,
} from "./motion";

export type LagReadout = {
  phase: number;
  logEnd: number;
  position: number;
  lag: number;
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
  onChange: (readout: LagReadout) => void;
}

const EDGE = "#56554e";
const SURFACE = "#dedcd5";
const LANE = "#f5f4f0";
const READ = "#66886b";
const BACKLOG = "#d9a441";
const INK = "#21201c";
const GRID = "#e4e3de";
const BURST = "#fbefd5";

const WALL = {
  left: LOG_LEFT - 0.15,
  right: LOG_RIGHT + 1.15,
  bottom: CHART.bottom - 0.5,
  top: CHART.top + 0.5,
};

// Lag shown as a whole number of records; the curve itself is continuous.
const wholeLag = (value: number) => Math.max(0, Math.round(value - 0.05));

function Label({
  position,
  children,
  tone = "plain",
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "actor" | "axis" | "phase" | "head";
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-lag-label kafka-lag-label-${tone}`}
    >
      {children}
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
  // Narrow stages fit by width; the chart still reads above the log.
  const compact = size.width < 520;
  const fitted = compact
    ? Math.min(size.width / 11.3, size.height / 6)
    : Math.min(size.width / 11.3, size.height / 5.8);
  // Only an explicit reset or a layout change replaces the reader's orbit.
  useEffect(() => {
    const [x, y, z] = TARGET;
    camera.position.set(x + 0.25, y + 2.4, z + 9.5);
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
      minPolarAngle={0.9}
      maxPolarAngle={1.5}
      minAzimuthAngle={-0.8}
      maxAzimuthAngle={0.8}
    />
  );
}

function setBar(mesh: Mesh | null, from: number, to: number) {
  if (!mesh) return;
  const width = Math.max(0, to - from);
  mesh.visible = width > 0.001;
  mesh.scale.x = Math.max(width, 0.001);
  mesh.position.x = from + width / 2;
}

function Chart({
  line,
  head,
  headLabel,
  cursor,
}: {
  line: React.RefObject<unknown>;
  head: React.RefObject<Group | null>;
  headLabel: React.RefObject<HTMLSpanElement | null>;
  cursor: React.RefObject<Group | null>;
}) {
  const z = CHART.z + 0.02;
  const ticks = [0, 4, 8];
  // Zero sits where both axes meet; its y tick already labels it.
  const times = [5, 10];
  return (
    <group>
      {/* Unlit, so the chart reads as paper rather than a shaded panel. */}
      <mesh
        position={[
          (WALL.left + WALL.right) / 2,
          (WALL.bottom + WALL.top) / 2,
          CHART.z - 0.01,
        ]}
      >
        <planeGeometry
          args={[WALL.right - WALL.left, WALL.top - WALL.bottom]}
        />
        <meshBasicMaterial color="#fdfdfc" toneMapped={false} />
        <Edges color="#c9c7bf" />
      </mesh>
      {/* The burst is the only time writes outpace reads. */}
      <mesh
        position={[
          (chartX(PHASES[1].start) + chartX(PHASES[1].end)) / 2,
          (CHART.bottom + CHART.top) / 2,
          CHART.z + 0.005,
        ]}
      >
        <planeGeometry
          args={[
            chartX(PHASES[1].end) - chartX(PHASES[1].start),
            CHART.top - CHART.bottom,
          ]}
        />
        <meshBasicMaterial color={BURST} toneMapped={false} />
      </mesh>
      {ticks.map((tick) => (
        <group key={tick}>
          <Line
            points={[
              [CHART.plotLeft, chartY(tick), z],
              [CHART.plotRight, chartY(tick), z],
            ]}
            color={tick === 0 ? "#8d8c86" : GRID}
            lineWidth={1}
          />
          <Label
            position={[CHART.plotLeft - 0.25, chartY(tick), z]}
            tone="axis"
          >
            {tick}
          </Label>
        </group>
      ))}
      <Line
        points={[
          [CHART.plotLeft, CHART.bottom, z],
          [CHART.plotLeft, CHART.top, z],
        ]}
        color="#8d8c86"
        lineWidth={1}
      />
      <Label position={[CHART.plotLeft + 0.4, CHART.top + 0.3, z]} tone="axis">
        lag
      </Label>
      {times.map((t) => (
        <Label
          key={t}
          position={[chartX(t), CHART.bottom - 0.24, z]}
          tone="axis"
        >
          {t} s
        </Label>
      ))}
      {PHASES.map((phase) => (
        <Label
          key={phase.id}
          position={[
            chartX((phase.start + Math.min(phase.end, END)) / 2),
            CHART.top - 0.2,
            z,
          ]}
          tone="phase"
        >
          {phase.label}
        </Label>
      ))}
      <Line
        ref={line as never}
        points={CHART_SAMPLES.map(([x, y]) => [x, y, z + 0.01] as Point)}
        color={INK}
        lineWidth={2.5}
      />
      <group ref={cursor}>
        <Line
          points={[
            [0, CHART.bottom, z + 0.005],
            [0, CHART.top, z + 0.005],
          ]}
          color="#8d8c86"
          lineWidth={1}
          dashed
          dashSize={0.06}
          gapSize={0.05}
        />
      </group>
      <group ref={head}>
        <mesh position={[0, 0, z + 0.02]}>
          <circleGeometry args={[0.07, 20]} />
          <meshBasicMaterial color={INK} toneMapped={false} />
        </mesh>
        {/* Right of the dot, so it never sits on the line already drawn. */}
        <Label position={[0.5, 0.02, z]} tone="head">
          <span ref={headLabel}>lag 0</span>
        </Label>
      </group>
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
  const producer = useRef<Group>(null);
  const writes = useRef<HTMLSpanElement>(null);
  const consumer = useRef<Group>(null);
  const reads = useRef<HTMLSpanElement>(null);
  const read = useRef<Mesh>(null);
  const backlog = useRef<Mesh>(null);
  const flag = useRef<Group>(null);
  const line = useRef<{ geometry: InstancedBufferGeometry }>(null);
  const head = useRef<Group>(null);
  const headLabel = useRef<HTMLSpanElement>(null);
  const cursor = useRef<Group>(null);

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

    for (let offset = 0; offset < TOTAL; offset++) {
      const record = records.current[offset];
      if (!record) continue;
      const pose = recordPose(offset, t);
      record.visible = pose.visible;
      record.position.set(pose.x, pose.y, 0);
      const label = recordLabels.current[offset];
      if (label) label.style.opacity = String(pose.label);
    }
    producer.current?.position.setX(producerX(t));
    consumer.current?.position.setX(consumerX(t));
    const { read: readRange, backlog: backlogRange } = bars(t);
    setBar(read.current, ...readRange);
    setBar(backlog.current, ...backlogRange);
    flag.current?.position.setX(edgeX(logEnd(t)));

    const phase = PHASES[phaseAt(t)];
    if (writes.current) writes.current.textContent = `writes ${phase.writes}/s`;
    if (reads.current) reads.current.textContent = `reads ${phase.reads}/s`;

    if (line.current) line.current.geometry.instanceCount = chartSegments(t);
    const [hx, hy] = chartHead(t);
    head.current?.position.set(hx, hy, 0);
    cursor.current?.position.setX(hx);
    const whole = wholeLag(lag(t));
    if (headLabel.current) headLabel.current.textContent = `lag ${whole}`;

    const readout: LagReadout = {
      phase: phaseAt(t),
      logEnd: landed(t),
      position: Math.floor(position(t) + 1e-6),
      lag: whole,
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

      <Chart line={line} head={head} headLabel={headLabel} cursor={cursor} />

      <Box
        position={[(LOG_LEFT + LOG_RIGHT) / 2, SLAB_TOP - 0.1, 0]}
        size={[LOG_WIDTH, 0.2, LOG_DEPTH]}
        color={SURFACE}
        edges="#a9a79f"
      />
      {Array.from({ length: TOTAL }, (_, offset) => (
        <group
          key={offset}
          ref={(node) => {
            records.current[offset] = node;
          }}
          visible={false}
        >
          <Box position={[0, 0, 0]} size={RECORD} color={recordColor(offset)} />
          <Label position={[0, RECORD[1] / 2 + 0.16, 0]}>
            <span
              className={`kafka-lag-offset${offset % 4 === 0 ? " kafka-lag-major" : ""}`}
              ref={(node) => {
                recordLabels.current[offset] = node;
              }}
              style={{ opacity: 0 }}
            >
              {offset}
            </span>
          </Label>
        </group>
      ))}
      {/* The log end: the next offset the producer will write. */}
      <group ref={flag}>
        <mesh position={[0, 0.3, -LOG_DEPTH / 2 + 0.04]}>
          <boxGeometry args={[0.03, 0.6, 0.03]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
      </group>

      <group ref={producer} position={[0, PRODUCER.y, 0]}>
        <ProducerCube position={[0, 0, 0]} size={PRODUCER.size} />
        <Label position={[0, PRODUCER.size[1] / 2 + 0.36, 0]} tone="actor">
          Producer
          <span className="kafka-lag-rate" ref={writes}>
            writes 1/s
          </span>
        </Label>
      </group>

      <Box
        position={[(LOG_LEFT + LOG_RIGHT) / 2, LANE_TOP - 0.03, LANE_Z]}
        size={[LOG_WIDTH, 0.06, LANE_DEPTH]}
        color={LANE}
        edges="#c9c7bf"
      />
      <mesh ref={read} position={[0, LANE_TOP + 0.03, LANE_Z]}>
        <boxGeometry args={[1, 0.06, LANE_DEPTH * 0.6]} />
        <meshStandardMaterial color={READ} roughness={1} />
      </mesh>
      {/* Backlog: written but not yet read. Its length is the lag. */}
      <mesh ref={backlog} position={[0, LANE_TOP + 0.03, LANE_Z]}>
        <boxGeometry args={[1, 0.07, LANE_DEPTH * 0.6]} />
        <meshStandardMaterial color={BACKLOG} roughness={1} />
      </mesh>
      <group ref={consumer} position={[0, 0, LANE_Z]}>
        <Box
          position={[0, LANE_TOP + CONSUMER.size[1] / 2, 0]}
          size={CONSUMER.size}
          color={READ}
        />
        {/* The stem marks the consumer's position on the offset axis. */}
        <mesh position={[CONSUMER.trail, LANE_TOP + 0.2, 0]}>
          <boxGeometry args={[0.03, 0.4, 0.03]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
        <Label
          position={[0, LANE_TOP - 0.05, LANE_DEPTH / 2 + 0.55]}
          tone="actor"
        >
          Consumer
          <span className="kafka-lag-rate" ref={reads}>
            reads 1/s
          </span>
        </Label>
      </group>
    </>
  );
}

export default function KafkaLagScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-consumer-lag"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [0.6, 4, 9], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow the lag in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
