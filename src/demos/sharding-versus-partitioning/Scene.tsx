import type { Bounds, Point } from "~/demos/temporal-2d/geometry";
import type { TemporalPlayback } from "~/demos/temporal-2d/playback";
import { Label, Node, SvgScene, Wire } from "~/demos/temporal-2d/Svg";
import { PARTITIONS, SHARDS, splitSnapshot } from "./model";

const QUERY_Y = 10;
const QUERY_HEIGHT = 62;
const LANE_Y = 132;
const ROUTER_HEIGHT = 38;
const ROW_Y = 190;
const ROW_HEIGHT = 58;
const ROW_STEP = 66;

const tenantRange = ([first, last]: readonly [number, number]) =>
  `${String(first).padStart(3, "0")}–${last}`;

export function SplitScene({ playback }: { playback: TemporalPlayback }) {
  const { query, partitions, shards } = splitSnapshot(playback.step);
  const { compact } = playback;
  const laneWidth = compact ? 140 : 276;
  const left = 12;
  const right = compact ? 168 : 312;
  const row = (x: number, index: number, width: number): Bounds => ({
    x,
    y: ROW_Y + index * ROW_STEP,
    width,
    height: ROW_HEIGHT,
  });
  const queryWire = (x: number): Point[] => [
    [x + laneWidth - 16, QUERY_Y + QUERY_HEIGHT],
    [x + laneWidth - 16, LANE_Y],
  ];
  const visitedPartitions = partitions.filter(({ visited }) => visited).length;
  const visitedShards = shards.filter(({ visited }) => visited).length;
  const shardRows = shards.map((shard, index) => ({
    ...shard,
    bounds: row(right + 28, index, laneWidth - 28),
  }));

  return (
    <SvgScene
      width={right + laneWidth + left}
      height={430}
      label={`${query.title}. The query reads ${visitedPartitions} of ${PARTITIONS.length} partitions in one database, or ${visitedShards} of ${SHARDS.length} shards behind a router.`}
    >
      {[left, right].map((x) => (
        <Wire
          key={x}
          points={queryWire(x)}
          tone="active"
          packet
          playback={playback}
        />
      ))}
      <Node
        bounds={{
          x: left,
          y: QUERY_Y,
          width: right + laneWidth - left,
          height: QUERY_HEIGHT,
        }}
        title="QUERY"
        lines={[compact ? query.shortSql : query.sql]}
        tone="active"
      />

      <Label x={left} y={112} size="title">
        {compact ? "BY created_at" : "PARTITIONED BY created_at"}
      </Label>
      <Node
        bounds={{ x: left, y: LANE_Y, width: laneWidth, height: 262 }}
        title="ONE DATABASE"
        tone="durable"
      />
      {partitions.map(({ name, table, visited }, index) => {
        const bounds = row(left + 12, index, laneWidth - 24);
        const state = visited ? "scan" : "skip";
        return (
          <Node
            key={name}
            bounds={bounds}
            title={name}
            lines={[compact ? state : table]}
            tone={visited ? "active" : "muted"}
            dashed={!visited}
          >
            {!compact && (
              <Label
                x={bounds.x + bounds.width - 12}
                y={bounds.y + 25}
                align="end"
              >
                {state}
              </Label>
            )}
          </Node>
        );
      })}

      <Label x={right} y={112} size="title">
        {compact ? "BY tenant_id" : "SHARDED BY tenant_id"}
      </Label>
      {/* The routes share a trunk, so the ones in use are drawn last. */}
      {[...shardRows]
        .sort((a, b) => Number(a.visited) - Number(b.visited))
        .map(({ name, visited, bounds }) => {
          const y = bounds.y + bounds.height / 2;
          return (
            <Wire
              key={name}
              points={[
                [right + 12, LANE_Y + ROUTER_HEIGHT],
                [right + 12, y],
                [bounds.x, y],
              ]}
              tone={visited ? "active" : "muted"}
              packet={visited}
              playback={playback}
            />
          );
        })}
      {shardRows.map(({ name, tenants, visited, bounds }) => (
        <Node
          key={name}
          bounds={bounds}
          title={name}
          lines={[`${compact ? "" : "tenants "}${tenantRange(tenants)}`]}
          tone={visited ? "active" : "muted"}
          dashed={!visited}
        >
          {!compact && (
            <Label
              x={bounds.x + bounds.width - 12}
              y={bounds.y + 25}
              align="end"
            >
              {visited ? "query" : "skip"}
            </Label>
          )}
        </Node>
      ))}
      <Node
        bounds={{
          x: right,
          y: LANE_Y,
          width: laneWidth,
          height: ROUTER_HEIGHT,
        }}
        title="ROUTER"
        tone="active"
      />

      <Label x={left} y={418} size="title">
        {`${visitedPartitions} of ${PARTITIONS.length} partitions`}
      </Label>
      <Label x={right} y={418} size="title">
        {`${visitedShards} of ${SHARDS.length} shards`}
      </Label>
    </SvgScene>
  );
}
