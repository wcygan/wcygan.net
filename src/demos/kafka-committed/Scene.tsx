import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Edges,
  Html,
  Line,
  OrbitControls,
  type EdgesRef,
} from "@react-three/drei";
import {
  Color,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type OrthographicCamera,
} from "three";
import { recordColor } from "~/demos/kafka-retained/model";
import {
  atRisk,
  down,
  LANES,
  laneReadout,
  ORDERS,
  phaseAt,
  processingProgress,
  RECORDS,
  RESTART,
  SCHEDULES,
  skipMark,
  skipped,
  type LaneId,
  type LaneReadout,
} from "./model";
import {
  AXIS_Z,
  edgeX,
  LANE_DEPTH,
  LANE_TOP,
  LANE_Z,
  LOG_DEPTH,
  LOG_LEFT,
  LOG_RIGHT,
  LOG_WIDTH,
  READOUT_X,
  RECORD,
  RECORD_Y,
  slotX,
  TARGET,
  TILE,
  tileY,
  type Point,
} from "./layout";
import { markers, tilePose } from "./motion";

export type CommittedReadout = {
  phase: number;
  lanes: Record<LaneId, LaneReadout>;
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
  onChange: (readout: CommittedReadout) => void;
}

const EDGE = "#56554e";
const INK = "#21201c";
const SURFACE = "#dedcd5";
const LANE = new Color("#f5f4f0");
const LANE_DOWN = new Color("#f6dde1");
const FAILURE = "#c12e46";
/** Each lane's consumer color; the gap color names what a crash would cost. */
const CURSOR: Record<LaneId, string> = { after: "#3f6797", before: "#7d5ba6" };
const GAP: Record<LaneId, string> = { after: "#e2b04a", before: "#e59aa7" };
const REPEAT = "#b7791f";

// Before a restart: what a crash now would cost. After: what it did cost.
const RISK: Record<LaneId, (n: number) => string> = {
  after: (n) => `${n} uncommitted`,
  before: (n) => `${n} unprocessed`,
};
const COST: Record<LaneId, (n: number) => string> = {
  after: (n) => `${n} replayed`,
  before: (n) => `${n} skipped`,
};

function Label({
  position,
  children,
  tone = "plain",
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "record" | "axis" | "readout" | "repeat";
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-committed-label kafka-committed-label-${tone}`}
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
  // Narrow stages look down more steeply so the two lanes separate.
  const compact = size.width < 520;
  const fitted = compact
    ? Math.min(size.width / 10.4, size.height / 7.4)
    : Math.min(size.width / 10.8, size.height / 6);
  // Only an explicit reset or a layout change replaces the reader's orbit.
  // Narrow stages shift right so each lane's readout fits beside it.
  const target: Point = compact
    ? [TARGET[0] + 0.35, TARGET[1], TARGET[2]]
    : TARGET;
  useEffect(() => {
    const [x, y, z] = target;
    if (compact) camera.position.set(x + 0.2, y + 9.5, z + 5.2);
    else camera.position.set(x + 1.6, y + 7.4, z + 7.4);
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
      minPolarAngle={0.2}
      maxPolarAngle={1.3}
      minAzimuthAngle={-0.9}
      maxAzimuthAngle={0.9}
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

type LaneRefs = {
  surface: MeshStandardMaterial | null;
  gap: Mesh | null;
  cursor: Group | null;
  cursorMaterial: MeshStandardMaterial | null;
  flag: Group | null;
  tiles: (Group | null)[];
  repeats: (HTMLSpanElement | null)[];
  skips: (Mesh | null)[];
  skipEdges: (EdgesRef | null)[];
  position: HTMLSpanElement | null;
  committed: HTMLSpanElement | null;
  risk: HTMLSpanElement | null;
};

const emptyLane = (): LaneRefs => ({
  surface: null,
  gap: null,
  cursor: null,
  cursorMaterial: null,
  flag: null,
  tiles: [],
  repeats: [],
  skips: [],
  skipEdges: [],
  position: null,
  committed: null,
  risk: null,
});

const laneTint = new Color();

function updateLane(lane: LaneId, refs: LaneRefs, t: number) {
  const { processings } = SCHEDULES[lane];
  processings.forEach((p, i) => {
    const tile = refs.tiles[i];
    if (!tile) return;
    const pose = tilePose(lane, p, t);
    tile.visible = pose.visible;
    tile.position.set(pose.x, pose.y, pose.z);
    const repeat = refs.repeats[i];
    // "×2" appears only once the second copy has landed on the first.
    if (repeat)
      repeat.style.opacity = String(processingProgress(p, t) >= 1 ? 1 : 0);
  });
  skipped(lane).forEach((offset, i) => {
    const mark = skipMark(lane, offset, t);
    const mesh = refs.skips[i];
    if (mesh) {
      mesh.visible = mark > 0.001;
      (mesh.material as MeshStandardMaterial).opacity = 0.16 * mark;
    }
    const edges = refs.skipEdges[i];
    if (edges) edges.material.opacity = mark;
  });

  const { cursor, flag, gap } = markers(lane, t);
  refs.cursor?.position.setX(cursor);
  refs.flag?.position.setX(flag);
  setBar(refs.gap, gap[0], gap[1]);
  const level = down(t);
  refs.surface?.color.copy(laneTint.copy(LANE).lerp(LANE_DOWN, level));
  refs.cursorMaterial?.color.set(level > 0.5 ? FAILURE : CURSOR[lane]);

  const readout = laneReadout(lane, t);
  if (refs.position) {
    refs.position.textContent = readout.crashed
      ? "crashed"
      : `position ${readout.position}`;
    refs.position.dataset.state = readout.crashed ? "crashed" : "running";
  }
  if (refs.committed) {
    refs.committed.textContent = `committed ${readout.committed}`;
  }
  if (refs.risk) {
    const cost = lane === "after" ? readout.twice : readout.skipped;
    const risk = atRisk(lane, t);
    const after = t >= RESTART;
    refs.risk.textContent = after ? COST[lane](cost) : RISK[lane](risk);
    refs.risk.style.opacity = (after ? cost : risk) > 0 ? "1" : "0";
  }
  return readout;
}

function LaneView({ lane, refs }: { lane: LaneId; refs: LaneRefs }) {
  const z = LANE_Z[lane];
  const { processings } = SCHEDULES[lane];
  const skips = skipped(lane);
  return (
    <group>
      <mesh position={[(LOG_LEFT + LOG_RIGHT) / 2, LANE_TOP - 0.03, z]}>
        <boxGeometry args={[LOG_WIDTH, 0.06, LANE_DEPTH]} />
        <meshStandardMaterial
          ref={(node) => {
            refs.surface = node;
          }}
          color={LANE}
          roughness={1}
        />
        <Edges color="#c9c7bf" threshold={15} />
      </mesh>
      {/* What a crash now would cost: replayed (after) or skipped (before). */}
      <mesh
        ref={(node) => {
          refs.gap = node;
        }}
        position={[0, LANE_TOP + 0.005, z - LANE_DEPTH * 0.32]}
        visible={false}
      >
        <boxGeometry args={[1, 0.02, LANE_DEPTH * 0.3]} />
        <meshStandardMaterial color={GAP[lane]} roughness={1} />
      </mesh>

      {processings.map((p, i) => (
        <group
          key={i}
          ref={(node) => {
            refs.tiles[i] = node;
          }}
          visible={false}
        >
          <Box
            position={[0, 0, 0]}
            size={TILE}
            color={recordColor(p.offset)}
            edges={p.level > 0 ? REPEAT : EDGE}
          />
          {p.level > 0 && (
            <Label position={[0, TILE[1] / 2 + 0.2, 0]} tone="repeat">
              <span
                ref={(node) => {
                  refs.repeats[i] = node;
                }}
                style={{ opacity: 0 }}
              >
                ×2
              </span>
            </Label>
          )}
        </group>
      ))}
      {skips.map((offset, i) => (
        <mesh
          key={offset}
          ref={(node) => {
            refs.skips[i] = node;
          }}
          position={[slotX(offset), tileY(0), z]}
          visible={false}
        >
          <boxGeometry args={TILE} />
          <meshStandardMaterial
            color={FAILURE}
            roughness={1}
            transparent
            opacity={0}
            depthWrite={false}
          />
          <Edges
            ref={(node) => {
              refs.skipEdges[i] = node;
              if (node) {
                node.material.transparent = true;
                node.material.opacity = 0;
              }
            }}
            color={FAILURE}
            threshold={15}
          />
        </mesh>
      ))}

      {/* The consumer: the next offset it will process. */}
      <group
        ref={(node) => {
          refs.cursor = node;
        }}
        position={[edgeX(0), 0, z + 0.12]}
      >
        <mesh position={[0, LANE_TOP + 0.3, 0]}>
          <boxGeometry args={[0.05, 0.6, 0.05]} />
          <meshStandardMaterial
            ref={(node) => {
              refs.cursorMaterial = node;
            }}
            color={CURSOR[lane]}
            roughness={1}
          />
        </mesh>
        <mesh position={[0, LANE_TOP + 0.64, 0]}>
          <sphereGeometry args={[0.08, 16, 12]} />
          <meshStandardMaterial color={CURSOR[lane]} roughness={1} />
        </mesh>
      </group>

      {/* The committed offset: a bookmark flag a restart returns to. */}
      <group
        ref={(node) => {
          refs.flag = node;
        }}
        position={[edgeX(0), 0, z - LANE_DEPTH / 2 + 0.06]}
      >
        <mesh position={[0, LANE_TOP + 0.4, 0]}>
          <boxGeometry args={[0.035, 0.8, 0.035]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
        {/* The cloth points back over what the commit covers. */}
        <mesh position={[-0.15, LANE_TOP + 0.7, 0]}>
          <boxGeometry args={[0.28, 0.18, 0.02]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
      </group>

      <Label position={[READOUT_X, LANE_TOP, z]} tone="readout">
        <div className="kafka-committed-start">
          <b>{lane === "after" ? "Commit after" : "Commit before"}</b>
          <b>processing</b>
          <span
            className="kafka-committed-position"
            data-lane={lane}
            ref={(node) => {
              refs.position = node;
            }}
          >
            position 0
          </span>
          <span
            className="kafka-committed-flag"
            ref={(node) => {
              refs.committed = node;
            }}
          >
            committed 0
          </span>
          <span
            className="kafka-committed-risk"
            data-lane={lane}
            ref={(node) => {
              refs.risk = node;
            }}
            style={{ opacity: 0 }}
          >
            {RISK[lane](0)}
          </span>
        </div>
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
  const lanes = useRef<Record<LaneId, LaneRefs>>({
    after: emptyLane(),
    before: emptyLane(),
  });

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
    const readout: CommittedReadout = {
      phase: phaseAt(t),
      lanes: {
        after: updateLane("after", lanes.current.after, t),
        before: updateLane("before", lanes.current.before, t),
      },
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

  const guideEnd = AXIS_Z - 0.2;
  return (
    <>
      <Camera view={view} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[-3, 8, 6]} intensity={1.9} />

      <Box
        position={[(LOG_LEFT + LOG_RIGHT) / 2, -0.15, 0]}
        size={[LOG_WIDTH, 0.2, LOG_DEPTH]}
        color={SURFACE}
        edges="#a9a79f"
      />
      {ORDERS.map(({ order, amount }, offset) => (
        <group key={offset}>
          <Box
            position={[slotX(offset), RECORD_Y, 0]}
            size={RECORD}
            color={recordColor(offset)}
          />
          <Label position={[slotX(offset), RECORD_Y + 0.52, 0]} tone="record">
            <b>#{order}</b>
            <span>${amount}</span>
          </Label>
        </group>
      ))}

      {/* Offset guides carry each record boundary across both lanes. */}
      {Array.from({ length: RECORDS + 1 }, (_, offset) => (
        <Line
          key={offset}
          points={[
            [edgeX(offset), -0.05, LOG_DEPTH / 2],
            [edgeX(offset), LANE_TOP - 0.02, guideEnd],
          ]}
          color="#a9a79f"
          lineWidth={1}
          dashed
          dashSize={0.07}
          gapSize={0.06}
        />
      ))}
      {Array.from({ length: RECORDS }, (_, offset) => (
        <Label
          key={offset}
          position={[slotX(offset), LANE_TOP, AXIS_Z]}
          tone="axis"
        >
          {offset}
        </Label>
      ))}

      {LANES.map((lane) => (
        <LaneView key={lane} lane={lane} refs={lanes.current[lane]} />
      ))}
    </>
  );
}

export default function KafkaCommittedScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-committed-offsets"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [2.4, 7.4, 9.5], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow each consumer in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
