import { SceneCanvas } from "~/demos/shared/SceneCanvas";
import { ProducerCube } from "~/demos/shared/ProducerCube";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Edges,
  Html,
  Line,
  OrbitControls,
  type EdgesRef,
} from "@react-three/drei";
import { Color } from "three";
import type {
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
} from "three";
import { recordColor } from "~/demos/kafka-retained/model";
import {
  ANALYTICS_X,
  BEAM,
  BEAM_FROM,
  BEAM_TO,
  BEAM_Y,
  BREAK_GAP,
  BREAK_X,
  CHECKOUT_X,
  CHIP_DZ,
  DIRECT_PLATFORM,
  DIRECT_TITLE_Z,
  DIRECT_Z,
  edgeX,
  KAFKA_PLATFORM,
  KAFKA_TITLE_Z,
  LANE_Z,
  LOG_WIDTH,
  LOG_Z,
  NAME_DZ,
  PLATFORM_WIDTH,
  RECORD,
  RECORD_Y,
  SERVICE,
  SERVICE_Y,
  slotX,
  TARGET,
  TILE_Z,
  type Point,
} from "./layout";
import {
  countsAt,
  directFails,
  logEnd,
  offline as offlineCurve,
  ORDERS,
  phaseAt,
  position as positionCurve,
  readAt,
  sendAt,
  type Counts,
} from "./model";
import { copyPose, directPose, recordPose, tileOpacity } from "./motion";

export type Readout = Counts & { phase: number };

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
  onChange: (readout: Readout) => void;
}

const INK = "#21201c";
const EDGE = "#56554e";
const PLATFORM = "#e4e2dc";
const SERVICE_FILL = "#fdfdfc";
const OFFLINE_FILL = "#f6dde1";
const FAILURE = "#c12e46";
const SUCCESS = "#187636";
const ANALYTICS = "#66886b";
const LAG = "#d9a441";
const LOG_SURFACE = "#d6d4cd";

const serviceFill = new Color(SERVICE_FILL);
const offlineFill = new Color(OFFLINE_FILL);
const failure = new Color(FAILURE);
const edge = new Color(EDGE);

function Label({
  position,
  children,
  tone = "plain",
}: {
  position: Point;
  children: ReactNode;
  tone?: "plain" | "title" | "service" | "chip" | "break" | "tile";
}) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[2, 0]}
      className={`kafka-independent-label kafka-independent-label-${tone}`}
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
  // Narrow stages look down more steeply so the two platforms separate.
  const compact = size.width < 520;
  const fitted = compact
    ? Math.min(size.width / 12.8, size.height / 8.2)
    : Math.min(size.width / 12.4, size.height / 7.4);
  useEffect(() => {
    const [x, y, z] = TARGET;
    // Both paths run left to right across the screen, one above the other,
    // with open floor between the two platforms.
    if (compact) camera.position.set(x + 0.3, 10, z + 4.4);
    else camera.position.set(x + 0.5, 9, z + 6.2);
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
      maxPolarAngle={1.32}
      minAzimuthAngle={-1.1}
      maxAzimuthAngle={1.1}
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

function setOpacity(mesh: Mesh | null, opacity: number) {
  if (!mesh) return;
  mesh.visible = opacity > 0.001;
  (mesh.material as MeshStandardMaterial).opacity = opacity;
}

type Refs<T> = { current: (T | null)[] };
const useList = <T,>() => useRef<(T | null)[]>([]) as Refs<T>;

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
  const [counts, setCounts] = useState<Counts>(() =>
    countsAt(reduced ? stopAt : 0),
  );
  const [offline, setOffline] = useState(false);

  const records = useList<Group>();
  const recordLabels = useList<HTMLSpanElement>();
  const calls = useList<Group>();
  const callMeshes = useList<Mesh>();
  const tiles = useList<Mesh>();
  const tileLabels = useList<HTMLSpanElement>();
  const copies = useList<Mesh>();
  const analytics = useList<Mesh>();
  const analyticsEdges = useList<EdgesRef>();
  const beamLeft = useRef<Mesh>(null);
  const beamRight = useRef<Mesh>(null);
  const breakLabel = useRef<HTMLSpanElement>(null);
  const read = useRef<Mesh>(null);
  const lagBar = useRef<Mesh>(null);
  const cursor = useRef<Group>(null);
  const endFlag = useRef<Group>(null);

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
    const now = seconds.current;

    const next = countsAt(now);
    setCounts((previous) =>
      JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
    const readout: Readout = { ...next, phase: phaseAt(now) };
    const key = JSON.stringify(readout);
    if (key !== reported.current) {
      reported.current = key;
      onChange(readout);
    }
    const o = offlineCurve(now);
    setOffline((previous) => (previous === o > 0.5 ? previous : o > 0.5));

    // Analytics dims on both platforms at once: one service, two paths.
    for (const mesh of analytics.current) {
      if (!mesh) continue;
      (mesh.material as MeshStandardMaterial).color
        .copy(serviceFill)
        .lerp(offlineFill, o);
    }
    for (const lines of analyticsEdges.current) {
      if (!lines) continue;
      lines.material.color.copy(edge).lerp(failure, o);
    }
    // The direct beam is rigid: when Analytics is down, it is broken.
    const gap = BREAK_GAP * o;
    setBar(beamLeft.current, BEAM_FROM, BREAK_X - gap / 2);
    setBar(beamRight.current, BREAK_X + gap / 2, BEAM_TO);
    if (beamRight.current) {
      (beamRight.current.material as MeshStandardMaterial).color
        .set(INK)
        .lerp(failure, o);
    }
    if (breakLabel.current) breakLabel.current.style.opacity = String(o);

    for (let i = 0; i < ORDERS; i++) {
      const send = sendAt(i, now);
      const failed = directFails(i);

      const call = calls.current[i];
      const callMesh = callMeshes.current[i];
      const pose = directPose(send, failed);
      if (call) {
        call.visible = pose.visible;
        call.position.set(pose.x, pose.y, DIRECT_Z);
        call.rotation.z = -pose.tilt;
      }
      if (callMesh) {
        const material = callMesh.material as MeshStandardMaterial;
        material.color.set(recordColor(i)).lerp(failure, pose.red);
        material.opacity = pose.opacity;
      }

      const tile = tiles.current[i];
      const shown = tileOpacity(send);
      setOpacity(tile, shown);
      if (tile) {
        (tile.material as MeshStandardMaterial).color.set(
          failed ? FAILURE : SUCCESS,
        );
      }
      const tileLabel = tileLabels.current[i];
      if (tileLabel) {
        tileLabel.style.opacity = String(shown);
        tileLabel.dataset.state = failed ? "failed" : "ok";
      }

      const record = records.current[i];
      const recordPoseNow = recordPose(i, send);
      if (record) {
        record.visible = recordPoseNow.visible;
        record.position.set(recordPoseNow.x, recordPoseNow.y, LOG_Z);
      }
      const recordLabel = recordLabels.current[i];
      if (recordLabel) {
        recordLabel.style.opacity = String(
          recordPoseNow.visible ? recordPoseNow.label : 0,
        );
      }

      const copy = copies.current[i];
      const copyNow = copyPose(i, readAt(i, now));
      if (copy) {
        copy.visible = copyNow.visible;
        copy.position.set(copyNow.x, copyNow.y, LOG_Z);
        copy.scale.setScalar(copyNow.scale);
      }
    }

    const end = logEnd(now);
    const position = positionCurve(now);
    setBar(read.current, edgeX(0), edgeX(position));
    setBar(lagBar.current, edgeX(position), edgeX(end));
    cursor.current?.position.setX(edgeX(position));
    endFlag.current?.position.setX(edgeX(end));

    if (now >= stopAt - 1e-9) {
      if (stopped.current !== stopAt) {
        stopped.current = stopAt;
        onStop(now);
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

      {/* Direct call: one rigid beam joins Checkout to Analytics. */}
      <Box
        position={[0, -0.2, DIRECT_PLATFORM.z]}
        size={[PLATFORM_WIDTH, 0.12, DIRECT_PLATFORM.depth]}
        color={PLATFORM}
        edges="#c9c7bf"
      />
      <Label position={[0, -0.1, DIRECT_TITLE_Z]} tone="title">
        Direct call
      </Label>
      <mesh ref={beamLeft} position={[0, BEAM_Y, DIRECT_Z]}>
        <boxGeometry args={[1, BEAM, BEAM]} />
        <meshStandardMaterial color={INK} roughness={1} />
      </mesh>
      <mesh ref={beamRight} position={[0, BEAM_Y, DIRECT_Z]}>
        <boxGeometry args={[1, BEAM, BEAM]} />
        <meshStandardMaterial color={INK} roughness={1} />
      </mesh>
      <Label position={[BREAK_X, BEAM_Y + 0.55, DIRECT_Z]} tone="break">
        <span ref={breakLabel} style={{ opacity: 0 }}>
          ×
        </span>
      </Label>
      {Array.from({ length: ORDERS }, (_, i) => (
        <group key={`tile-${i}`}>
          <mesh
            ref={(node) => {
              tiles.current[i] = node;
            }}
            position={[slotX(i), -0.1, TILE_Z]}
            visible={false}
          >
            <boxGeometry args={[RECORD[0], 0.08, 0.42]} />
            <meshStandardMaterial
              color={SUCCESS}
              roughness={1}
              transparent
              opacity={0}
            />
          </mesh>
          <Label position={[slotX(i), -0.05, TILE_Z]} tone="tile">
            <span
              ref={(node) => {
                tileLabels.current[i] = node;
              }}
              style={{ opacity: 0 }}
            >
              {i + 1}
            </span>
          </Label>
          <group
            ref={(node) => {
              calls.current[i] = node;
            }}
            position={[CHECKOUT_X, BEAM_Y + 0.27, DIRECT_Z]}
            visible={false}
          >
            <mesh
              ref={(node) => {
                callMeshes.current[i] = node;
              }}
            >
              <boxGeometry args={[0.42, 0.38, 0.5]} />
              <meshStandardMaterial
                color={recordColor(i)}
                roughness={1}
                transparent
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* Through Kafka: the log sits between the services. */}
      <Box
        position={[0, -0.2, KAFKA_PLATFORM.z]}
        size={[PLATFORM_WIDTH, 0.12, KAFKA_PLATFORM.depth]}
        color={PLATFORM}
        edges="#c9c7bf"
      />
      <Label position={[0, -0.1, KAFKA_TITLE_Z]} tone="title">
        Through Kafka
      </Label>
      <Box
        position={[0, -0.09, LOG_Z]}
        size={[LOG_WIDTH, 0.12, 0.95]}
        color={LOG_SURFACE}
        edges="#a9a79f"
      />
      {/* Two separate hops: Checkout only needs Kafka, and Analytics
          reads whenever it is running. */}
      {[
        [BEAM_FROM, edgeX(0) - 0.15],
        [edgeX(ORDERS) + 0.15, BEAM_TO],
      ].map(([from, to], i) => (
        <group key={`hop-${i}`}>
          <Line
            points={[
              [from, 0.02, LOG_Z],
              [to, 0.02, LOG_Z],
            ]}
            color="#8d8c86"
            lineWidth={1.2}
            dashed
            dashSize={0.12}
            gapSize={0.08}
          />
        </group>
      ))}
      {Array.from({ length: ORDERS + 1 }, (_, i) => (
        <Line
          key={`guide-${i}`}
          points={[
            [edgeX(i), -0.02, LOG_Z + 0.48],
            [edgeX(i), -0.13, LANE_Z + 0.22],
          ]}
          color="#9f9d95"
          lineWidth={1}
          dashed
          dashSize={0.07}
          gapSize={0.06}
        />
      ))}
      <mesh ref={read} position={[edgeX(0), -0.1, LANE_Z]} visible={false}>
        <boxGeometry args={[1, 0.07, 0.3]} />
        <meshStandardMaterial color={ANALYTICS} roughness={1} />
      </mesh>
      <mesh ref={lagBar} position={[edgeX(0), -0.11, LANE_Z]} visible={false}>
        <boxGeometry args={[1, 0.05, 0.3]} />
        <meshStandardMaterial color={LAG} roughness={1} />
      </mesh>
      <group ref={cursor} position={[edgeX(0), 0, LANE_Z]}>
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.5, 8]} />
          <meshStandardMaterial color={ANALYTICS} roughness={1} />
        </mesh>
        {/* In front of the lane, never over a record. */}
        <Label position={[0, -0.12, CHIP_DZ]} tone="chip">
          <span data-lag={counts.lag > 0 || undefined}>lag {counts.lag}</span>
        </Label>
      </group>
      {/* The log end: a line from the log through the lane. The lag bar
          ends here, so the distance needs no extra label. */}
      <group ref={endFlag} position={[edgeX(0), 0, LOG_Z]}>
        <Line
          points={[
            [0, -0.02, -0.48],
            [0, -0.12, LANE_Z - LOG_Z + 0.22],
          ]}
          color={INK}
          lineWidth={1.4}
        />
      </group>
      {Array.from({ length: ORDERS }, (_, i) => (
        <group key={`record-${i}`}>
          <group
            ref={(node) => {
              records.current[i] = node;
            }}
            position={[CHECKOUT_X, SERVICE_Y, LOG_Z]}
            visible={false}
          >
            <Box position={[0, 0, 0]} size={RECORD} color={recordColor(i)} />
            <Label position={[0, 0.42, 0]}>
              <span
                ref={(node) => {
                  recordLabels.current[i] = node;
                }}
                style={{ opacity: 0 }}
              >
                {i + 1}
              </span>
            </Label>
          </group>
          <mesh
            ref={(node) => {
              copies.current[i] = node;
            }}
            visible={false}
          >
            <boxGeometry args={RECORD} />
            <meshStandardMaterial color={recordColor(i)} roughness={1} />
            <Edges color={ANALYTICS} threshold={15} />
          </mesh>
        </group>
      ))}

      {/* The same two services appear on both platforms. */}
      {[DIRECT_Z, LOG_Z].map((z, side) => (
        <group key={z}>
          {/* On the Kafka path Checkout is a producer, so it wears the
              shared producer identity; the direct caller stays plain. */}
          {z === LOG_Z ? (
            <ProducerCube
              position={[CHECKOUT_X, SERVICE_Y, z]}
              size={SERVICE}
            />
          ) : (
            <Box
              position={[CHECKOUT_X, SERVICE_Y, z]}
              size={SERVICE}
              color={SERVICE_FILL}
            />
          )}
          <Label position={[CHECKOUT_X, -0.12, z + NAME_DZ]} tone="service">
            Checkout
          </Label>
          <mesh
            ref={(node) => {
              analytics.current[side] = node;
            }}
            position={[ANALYTICS_X, SERVICE_Y, z]}
          >
            <boxGeometry args={SERVICE} />
            <meshStandardMaterial color={SERVICE_FILL} roughness={1} />
            <Edges
              ref={(node) => {
                analyticsEdges.current[side] = node;
              }}
              color={EDGE}
              threshold={15}
            />
          </mesh>
          <Label position={[ANALYTICS_X, -0.12, z + NAME_DZ]} tone="service">
            Analytics
            <small data-offline={offline || undefined}>
              {offline ? "offline" : "online"}
            </small>
          </Label>
        </group>
      ))}
    </>
  );
}

export default function KafkaIndependentScene(props: Props) {
  return (
    <SceneCanvas
      sceneId="kafka-independent-processing"
      onReady={props.onReady}
      onUnavailable={props.onUnavailable}
      orthographic
      camera={{ position: [2, 7, 8.2], zoom: 50, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true }}
      fallback={
        <div className="kafka-scene-fallback">
          3D is unavailable. Follow both paths in the table below.
        </div>
      }
    >
      <World {...props} />
    </SceneCanvas>
  );
}
