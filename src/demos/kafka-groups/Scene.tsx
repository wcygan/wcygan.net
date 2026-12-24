import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { ProducerCube } from "~/demos/shared/ProducerCube";
import { useEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Edges, Html, OrbitControls } from "@react-three/drei";
import { Color, type Group, type Mesh, type OrthographicCamera } from "three";
import { recordColor } from "~/demos/kafka-retained/model";
import {
  GROUP_LABEL,
  GROUPS,
  MEMBERS,
  ownerOf,
  PARTITIONS,
  RECORDS,
  stateAt,
  WRITE_RATE,
  WRITES_END,
  writeOrder,
  type GroupId,
  type GroupsState,
  type Member,
  type PartitionId,
} from "./model";
import {
  BAR_Z,
  DOCK_X,
  edgeX,
  FIRST,
  LAST,
  LANE_CENTER,
  LANE_DEPTH,
  LANE_WIDTH,
  MEMBER,
  MEMBER_Y,
  PARTITION_LABEL_X,
  partitionZ,
  PLATFORM,
  PLATFORM_Y,
  PRODUCER,
  PRODUCER_Y,
  RECORD,
  RECORD_Z,
  SLAB_TOP,
  TARGET,
  type Point,
} from "./layout";
import { bars, recordPose } from "./motion";

interface Props {
  onReady: () => void;
  onUnavailable: () => void;
  /** Advance time while true; stop at `stopAt`. */
  running: boolean;
  stopAt: number;
  /** A new value restarts the story from 0 with empty logs. */
  resetKey: number;
  reduced: boolean;
  view: number;
  onStop: (seconds: number) => void;
  onChange: (state: GroupsState) => void;
}

const INK = "#21201c";
const EDGE = "#56554e";
const SURFACE = "#dedcd5";
const PLATFORM_FILL = "#ebe9e3";
// Written but not yet read by this group: its length is the lag. Neutral,
// because the member colours already use orange and gold.
const BACKLOG = "#9e9b92";

// The pad under a dock is a light tint of its owner's colour.
const tint = (hex: string) =>
  `#${new Color(hex).lerp(new Color(SURFACE), 0.55).getHexString()}`;

function Label({
  position,
  children,
  tone = "plain",
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "strong" | "group";
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-groups-label kafka-groups-label-${tone}`}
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
  edges?: string;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={1} />
      <Edges color={edges} threshold={15} />
    </mesh>
  );
}

function Camera({ view }: { view: number }) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<{
    target: { set: (...v: Point) => void };
    update: () => void;
  }>(null);
  // Narrow stages look down more steeply so the partitions separate.
  const compact = size.width < 520;
  // Narrow stages also shift left so the producer's tag stays on stage.
  const target: Point = compact
    ? [TARGET[0] - 0.25, TARGET[1], TARGET[2]]
    : TARGET;
  const fitted = compact
    ? Math.min(size.width / 11, size.height / 5.2)
    : Math.min(size.width / 10.2, size.height / 4.6);
  useEffect(() => {
    const [x, y, z] = target;
    // Nearly frontal: each partition reads as a row ending at its owners.
    if (compact) camera.position.set(x + 0.3, 10, z + 4.8);
    else camera.position.set(x + 0.9, 8, z + 7.2);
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

type BarRefs = { read: Mesh | null; backlog: Mesh | null; stem: Group | null };

type PartitionRefs = {
  records: (Group | null)[];
  labels: (HTMLSpanElement | null)[];
  bars: Record<GroupId, BarRefs>;
};

const emptyPartition = (): PartitionRefs => ({
  records: Array.from({ length: RECORDS }, () => null),
  labels: Array.from({ length: RECORDS }, () => null),
  bars: {
    shipping: { read: null, backlog: null, stem: null },
    analytics: { read: null, backlog: null, stem: null },
  },
});

function setBar(mesh: Mesh | null, from: number, to: number) {
  if (!mesh) return;
  const width = Math.max(0, to - from);
  mesh.visible = width > 0.001;
  mesh.scale.x = Math.max(width, 0.001);
  mesh.position.x = from + width / 2;
}

function GroupBar({
  group,
  partition,
  refs,
}: {
  group: GroupId;
  partition: PartitionId;
  refs: BarRefs;
}) {
  const z = partitionZ(partition) + BAR_Z[group];
  return (
    <>
      {/* Read so far, in the colour of the member that owns this partition. */}
      <mesh
        ref={(node) => {
          refs.read = node;
        }}
        position={[edgeX(0), SLAB_TOP + 0.04, z]}
        visible={false}
      >
        <boxGeometry args={[1, 0.07, 0.14]} />
        <meshStandardMaterial
          color={ownerOf(group, partition).color}
          roughness={1}
        />
      </mesh>
      {/* Landed but not yet read by this group: the group's lag here. */}
      <mesh
        ref={(node) => {
          refs.backlog = node;
        }}
        position={[edgeX(0), SLAB_TOP + 0.03, z]}
        visible={false}
      >
        <boxGeometry args={[1, 0.05, 0.14]} />
        <meshStandardMaterial color={BACKLOG} roughness={1} />
      </mesh>
      <group
        ref={(node) => {
          refs.stem = node;
        }}
        position={[edgeX(0), 0, z]}
      >
        <mesh position={[0, SLAB_TOP + 0.12, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.24, 8]} />
          <meshStandardMaterial color={INK} roughness={1} />
        </mesh>
      </group>
    </>
  );
}

function PartitionLane({
  partition,
  refs,
}: {
  partition: PartitionId;
  refs: PartitionRefs;
}) {
  const z = partitionZ(partition);
  return (
    <group>
      <Box
        position={[LANE_CENTER, SLAB_TOP - 0.1, z]}
        size={[LANE_WIDTH, 0.2, LANE_DEPTH]}
        color={SURFACE}
        edges="#a9a79f"
      />
      {/* Each dock pad takes its owner's colour, so the row reads as owned. */}
      {GROUPS.map((group) => (
        <mesh key={group} position={[DOCK_X[group], SLAB_TOP + 0.006, z]}>
          <boxGeometry args={[MEMBER[0] + 0.3, 0.012, LANE_DEPTH - 0.08]} />
          <meshStandardMaterial
            color={tint(ownerOf(group, partition).color)}
            roughness={1}
          />
        </mesh>
      ))}
      <Label position={[PARTITION_LABEL_X, SLAB_TOP, z]} tone="strong">
        P{partition}
      </Label>
      {/* One mesh per record from the producer to its slot: nothing swaps. */}
      {Array.from({ length: RECORDS }, (_, offset) => (
        <group
          key={offset}
          ref={(node) => {
            refs.records[offset] = node;
          }}
          visible={false}
          position={[PRODUCER.x, PRODUCER_Y, z + RECORD_Z]}
        >
          <mesh>
            <boxGeometry args={RECORD} />
            {/* Hue steps with write order, so the round robin is visible. */}
            <meshStandardMaterial
              color={recordColor(writeOrder(partition, offset))}
              roughness={1}
            />
            <Edges color={EDGE} threshold={15} />
          </mesh>
          <Label position={[0, 0.34, 0]}>
            <span
              ref={(node) => {
                refs.labels[offset] = node;
              }}
              style={{ opacity: 0 }}
            >
              {offset}
            </span>
          </Label>
        </group>
      ))}
      {GROUPS.map((group) => (
        <GroupBar
          key={group}
          group={group}
          partition={partition}
          refs={refs.bars[group]}
        />
      ))}
    </group>
  );
}

/** A member docks across exactly the partitions it owns. */
function MemberBox({ group, member }: { group: GroupId; member: Member }) {
  const zs = member.partitions.map(partitionZ);
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const depth = Math.max(...zs) - Math.min(...zs) + MEMBER[2];
  return (
    <group position={[DOCK_X[group], MEMBER_Y, z]}>
      <mesh>
        <boxGeometry args={[MEMBER[0], MEMBER[1], depth]} />
        <meshStandardMaterial color={member.color} roughness={1} />
        <Edges color={EDGE} threshold={15} />
      </mesh>
      <Label position={[0, MEMBER[1] / 2 + 0.01, 0]} tone="strong">
        <span
          className="kafka-groups-member"
          data-member={`${group}-${member.name}`}
        >
          <span className="kafka-groups-word">member </span>
          {member.name}
        </span>
      </Label>
    </group>
  );
}

function Groups({ rate }: { rate: React.RefObject<HTMLSpanElement | null> }) {
  return (
    <>
      {GROUPS.map((group) => (
        <group key={group}>
          <Box
            position={[DOCK_X[group], PLATFORM_Y, PLATFORM.z]}
            size={[PLATFORM.w, 0.12, PLATFORM.d]}
            color={PLATFORM_FILL}
            edges="#bcbab2"
          />
          {/* Shipping is named behind its platform and Analytics in front,
              so the two names never share a line. */}
          <Label
            position={[
              DOCK_X[group],
              PLATFORM_Y,
              group === "shipping"
                ? FIRST - LANE_DEPTH / 2 - 0.9
                : LAST + LANE_DEPTH / 2 + 0.35,
            ]}
            tone="group"
          >
            {GROUP_LABEL[group]} group
          </Label>
          {MEMBERS[group].map((member) => (
            <MemberBox key={member.name} group={group} member={member} />
          ))}
        </group>
      ))}
      {/* The producer spans every partition and appends to each in turn. */}
      <group position={[PRODUCER.x, PRODUCER_Y, PLATFORM.z]}>
        <ProducerCube position={[0, 0, 0]} size={PRODUCER.size} edge={EDGE} />
        {/* Above the box's back edge, clear of the partition names. */}
        <Label
          position={[
            0,
            PRODUCER.size[1] / 2 + 0.01,
            -PRODUCER.size[2] / 2 - 0.2,
          ]}
          tone="strong"
        >
          <span className="kafka-groups-member" data-member="producer">
            Producer{" "}
            <span className="kafka-groups-rate" ref={rate}>
              {WRITE_RATE * PARTITIONS.length}/s
            </span>
          </span>
        </Label>
      </group>
    </>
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
  const partitions = useRef<PartitionRefs[]>(PARTITIONS.map(emptyPartition));
  const rate = useRef<HTMLSpanElement>(null);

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

    for (const p of PARTITIONS) {
      const refs = partitions.current[p];
      for (let o = 0; o < RECORDS; o++) {
        const pose = recordPose(p, o, t);
        const record = refs.records[o];
        if (record) {
          record.visible = pose.visible;
          record.position.set(pose.x, pose.y, pose.z);
        }
        const label = refs.labels[o];
        if (label) label.style.opacity = String(pose.label);
      }
      for (const group of GROUPS) {
        const { read, backlog, stem } = bars(group, p, t);
        const bar = refs.bars[group];
        setBar(bar.read, ...read);
        setBar(bar.backlog, ...backlog);
        bar.stem?.position.setX(stem);
      }
    }
    if (rate.current) {
      rate.current.textContent =
        t < WRITES_END ? `${WRITE_RATE * PARTITIONS.length}/s` : "done";
    }

    // The table follows the scene: counts change as records land and as
    // each cursor passes a record.
    const shown = stateAt(t);
    const key = JSON.stringify(shown);
    if (key !== reported.current) {
      reported.current = key;
      onChange(shown);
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
      <Groups rate={rate} />
      {PARTITIONS.map((p) => (
        <PartitionLane key={p} partition={p} refs={partitions.current[p]} />
      ))}
    </>
  );
}

export default function KafkaGroupsScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-consumer-groups"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [1.5, 8, 7.2], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow each group's progress in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
