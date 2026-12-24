import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { ProducerCube } from "~/demos/shared/ProducerCube";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Edges, Html, Line, OrbitControls } from "@react-three/drei";
import type {
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
} from "three";
import {
  CAPACITY,
  GROUP_COLOR,
  GROUP_LABEL,
  GROUPS,
  recordColor,
  stateAt,
  type GroupId,
  type RetainedState,
} from "./model";
import {
  edgeX,
  LANE_DEPTH,
  LANE_Y,
  laneZ,
  LOG_WIDTH,
  PRODUCER,
  RECORD,
  slotX,
  TARGET,
  type Point,
} from "./layout";
import { copyPose, flagX, lanePose, recordPose } from "./motion";

interface Props {
  onReady: () => void;
  onUnavailable: () => void;
  /** Advance the clock while true; it never passes `stopAt`. */
  running: boolean;
  stopAt: number;
  /** Changing this rewinds the clock to 0. */
  resetKey: number;
  reduced: boolean;
  view: number;
  onStop: (seconds: number) => void;
  onChange: (state: RetainedState, seconds: number) => void;
}

const INK = "#21201c";
const EDGE = "#56554e";
const SURFACE = "#dedcd5";
const LANE = "#f5f4f0";
const LAG = "#bdbbb3";

function Label({
  position,
  children,
  tone = "plain",
  group,
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "chip" | "group";
  group?: GroupId;
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-retained-label kafka-retained-label-${tone}`}
    >
      {group ? <span data-group={group}>{children}</span> : children}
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
  // Narrow stages look down more steeply so the lanes separate vertically.
  const compact = size.width < 520;
  const target: Point = compact ? [-0.05, 0, TARGET[2]] : TARGET;
  const fitted = compact
    ? Math.min(size.width / 11, size.height / 6)
    : Math.min(size.width / 10.6, size.height / 4.6);
  // Only an explicit reset or a layout change replaces the reader's orbit.
  useEffect(() => {
    const [x, y, z] = compact ? [-0.05, 0, TARGET[2]] : TARGET;
    if (compact) camera.position.set(x + 0.5, 9.5, z + 5.2);
    else camera.position.set(x + 2.4, 6.6, z + 8.2);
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
      target={target}
      enablePan={false}
      enableDamping={false}
      minZoom={fitted * 0.7}
      maxZoom={fitted * 2.2}
      minPolarAngle={0.12}
      maxPolarAngle={1.32}
      minAzimuthAngle={-1.1}
      maxAzimuthAngle={1.1}
    />
  );
}

function Lane({
  group,
  index,
  refs,
}: {
  group: GroupId;
  index: number;
  refs: LaneRefs;
}) {
  const z = laneZ(index);
  const color = GROUP_COLOR[group];
  // The steeper narrow-stage camera stacks the lanes tighter on screen, so
  // the chip sits lower and the group name further out.
  const compact = useThree((state) => state.size.width < 520);
  return (
    <group>
      <Box
        position={[0, LANE_Y, z]}
        size={[LOG_WIDTH, 0.06, LANE_DEPTH]}
        color={LANE}
        edges="#c9c7bf"
      />
      <Label
        position={[edgeX(0) - (compact ? 1.12 : 0.85), LANE_Y + 0.05, z]}
        tone="group"
        group={group}
      >
        {GROUP_LABEL[group]}
      </Label>
      {/* Records behind the group's position: unit-wide, scaled in x. */}
      <mesh ref={refs.read} position={[edgeX(0), LANE_Y + 0.06, z]}>
        <boxGeometry args={[1, 0.07, LANE_DEPTH * 0.62]} />
        <meshStandardMaterial color={color} roughness={1} />
      </mesh>
      {/* Lag: retained records the group has not read yet. */}
      <mesh ref={refs.lag} position={[edgeX(0), LANE_Y + 0.045, z]}>
        <boxGeometry args={[1, 0.04, LANE_DEPTH * 0.62]} />
        <meshStandardMaterial color={LAG} roughness={1} />
      </mesh>
      <group ref={refs.cursor} position={[edgeX(0), 0, z]}>
        <mesh position={[0, LANE_Y + 0.28, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.5, 8]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
        <Label
          position={[compact ? 0.2 : 0, LANE_Y + (compact ? 0.48 : 0.72), 0]}
          tone="chip"
          group={group}
        >
          <span ref={refs.number}>0</span>
        </Label>
      </group>
      <mesh ref={refs.copy} visible={false}>
        <boxGeometry
          args={[RECORD[0] * 0.62, RECORD[1] * 0.62, RECORD[2] * 0.62]}
        />
        <meshStandardMaterial roughness={1} />
        <Edges color={color} threshold={15} />
      </mesh>
    </group>
  );
}

type LaneRefs = {
  cursor: React.RefObject<Group | null>;
  read: React.RefObject<Mesh | null>;
  lag: React.RefObject<Mesh | null>;
  copy: React.RefObject<Mesh | null>;
  number: React.RefObject<HTMLSpanElement | null>;
};

function useLaneRefs(): LaneRefs {
  return {
    cursor: useRef<Group>(null),
    read: useRef<Mesh>(null),
    lag: useRef<Mesh>(null),
    copy: useRef<Mesh>(null),
    number: useRef<HTMLSpanElement>(null),
  };
}

function setBar(mesh: Mesh | null, from: number, to: number) {
  if (!mesh) return;
  const width = Math.max(0, to - from);
  mesh.visible = width > 0.001;
  mesh.scale.x = Math.max(width, 0.001);
  mesh.position.x = from + width / 2;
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
  const lanes = {
    shipping: useLaneRefs(),
    fraud: useLaneRefs(),
    analytics: useLaneRefs(),
  } satisfies Record<GroupId, LaneRefs>;
  const records = useRef<(Group | null)[]>([]);
  const recordLabels = useRef<(HTMLSpanElement | null)[]>([]);
  const endFlag = useRef<Group>(null);
  const endNumber = useRef<HTMLSpanElement>(null);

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
    const whole = stateAt(t);

    for (let offset = 0; offset < CAPACITY; offset++) {
      const pose = recordPose(offset, t);
      const record = records.current[offset];
      if (record) {
        record.visible = pose.visible;
        record.position.set(pose.x, pose.y, 0);
      }
      const label = recordLabels.current[offset];
      if (label) label.style.opacity = String(pose.visible ? pose.label : 0);
    }

    for (const group of GROUPS) {
      const refs = lanes[group];
      const lane = lanePose(group, t);
      refs.cursor.current?.position.setX(lane.cursor);
      setBar(refs.read.current, ...lane.read);
      setBar(refs.lag.current, ...lane.lag);
      if (refs.number.current) {
        refs.number.current.textContent = String(whole.positions[group]);
      }
      const copy = refs.copy.current;
      if (copy) {
        const pose = copyPose(group, t);
        copy.visible = pose.visible;
        if (pose.visible) {
          copy.position.set(pose.x, pose.y, pose.z);
          copy.scale.setScalar(pose.scale);
          (copy.material as MeshStandardMaterial).color.set(
            recordColor(pose.offset),
          );
        }
      }
    }

    endFlag.current?.position.setX(flagX(t));
    if (endNumber.current) endNumber.current.textContent = String(whole.logEnd);

    const key = JSON.stringify(whole);
    if (key !== reported.current) {
      reported.current = key;
      onChange(whole, t);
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

      <Box
        position={[0, -0.15, 0]}
        size={[LOG_WIDTH, 0.2, 1]}
        color={SURFACE}
        edges="#a9a79f"
      />
      <Label position={[edgeX(0) - 1.15, 0.05, 0]}>Partition 0</Label>
      {/* Offset guides carry each record boundary from the log across every
          group's lane, so positions compare directly against the log. */}
      {Array.from({ length: CAPACITY + 2 }, (_, offset) => (
        <Line
          key={offset}
          points={[
            [edgeX(offset), -0.05, 0.5],
            [edgeX(offset), -0.09, laneZ(GROUPS.length - 1) + LANE_DEPTH / 2],
          ]}
          color="#9f9d95"
          lineWidth={1}
          dashed
          dashSize={0.07}
          gapSize={0.06}
        />
      ))}
      {/* One mesh per record for its whole life: it launches from inside
          the producer and comes to rest in its slot, so nothing swaps. */}
      {Array.from({ length: CAPACITY }, (_, offset) => (
        <group
          key={offset}
          ref={(node) => {
            records.current[offset] = node;
          }}
          visible={false}
          position={[PRODUCER.x, PRODUCER.y, 0]}
        >
          <Box position={[0, 0, 0]} size={RECORD} color={recordColor(offset)} />
          <Label position={[0, 0.42, 0]}>
            <span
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

      <group ref={endFlag} position={[edgeX(4), 0, 0]}>
        <mesh position={[0, 0.42, -0.5]}>
          <boxGeometry args={[0.03, 1.05, 0.03]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
        <Label position={[0, 1.12, -0.5]}>
          log end <span ref={endNumber}>4</span>
        </Label>
      </group>

      <ProducerCube
        position={[PRODUCER.x, PRODUCER.y, 0]}
        size={PRODUCER.size}
      />
      <Label position={[PRODUCER.x, 1.12, 0]}>Producer</Label>

      {GROUPS.map((group, index) => (
        <Lane key={group} group={group} index={index} refs={lanes[group]} />
      ))}
    </>
  );
}

export default function KafkaRetainedScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-retained-records"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [2.5, 6.6, 9.4], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow each group's offset in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
