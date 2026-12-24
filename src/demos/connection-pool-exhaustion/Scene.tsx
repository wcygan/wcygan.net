import {
  type Bounds,
  type Point,
  port,
  route,
} from "~/demos/temporal-2d/geometry";
import type { TemporalPlayback } from "~/demos/temporal-2d/playback";
import {
  Label,
  Node,
  SvgScene,
  type Tone,
  Wire,
} from "~/demos/temporal-2d/Svg";
import { type Connection, POOL_SIZE, poolSnapshot } from "./model";

const CONNECTION: Record<Connection, { line: string; tone: Tone }> = {
  idle: { line: "Idle", tone: "muted" },
  lookup: { line: "Lookup by ID", tone: "durable" },
  scan: { line: "SELECT * FROM table;", tone: "active" },
};

function layout(compact: boolean) {
  const connections = Array.from(
    { length: POOL_SIZE },
    (_, index): Bounds =>
      compact
        ? { x: 12, y: 160 + index * 76, width: 296, height: 66 }
        : { x: 268, y: 40 + index * 78, width: 320, height: 68 },
  );
  const requests = Array.from(
    { length: POOL_SIZE - 1 },
    (_, index): Bounds =>
      compact
        ? { x: 12 + index * 102, y: 34, width: 92, height: 60 }
        : { x: 12, y: 40 + index * 78, width: 180, height: 68 },
  );
  return { connections, requests };
}

export function PoolScene({ playback }: { playback: TemporalPlayback }) {
  const state = poolSnapshot(playback.step);
  const { compact } = playback;
  const { connections, requests } = layout(compact);
  const waitingTone: Tone = state.timedOut ? "failure" : "waiting";

  return (
    <SvgScene
      width={compact ? 320 : 600}
      height={compact ? 466 : 356}
      label={`${state.title}. Busy connections: ${state.busy} of ${POOL_SIZE}. ${state.timedOut ? "Timed-out" : "Waiting"} requests: ${state.waiting.length}.`}
    >
      <Label x={requests[0].x} y={22} size="title">
        WAITING
      </Label>
      <Label
        x={connections[0].x}
        y={compact ? 148 : 22}
        size="title"
      >{`POOL · ${POOL_SIZE} CONNECTIONS`}</Label>

      {state.waiting.map((query, index) => {
        const request = requests[index];
        const target = state.borrows[index];
        const bends: Point[] = [
          [230, port(request, "right")[1]],
          [230, port(connections[target ?? index], "left")[1]],
        ];
        return (
          <g key={index}>
            <Wire
              points={
                compact
                  ? [
                      port(request, "bottom"),
                      [port(request, "bottom")[0], request.y + 88],
                    ]
                  : route(
                      request,
                      "right",
                      connections[target ?? index],
                      "left",
                      bends,
                    )
              }
              tone={target === undefined ? waitingTone : "muted"}
              packet={target !== undefined}
              playback={playback}
            />
            <Node
              bounds={request}
              title={
                query === "scan" ? (compact ? "SCAN" : "FULL SCAN") : "LOOKUP"
              }
              lines={[state.timedOut ? "Timed out" : "Waiting"]}
              tone={waitingTone}
              dashed={state.timedOut}
            />
          </g>
        );
      })}

      {state.connections.map((connection, index) => {
        const bounds = connections[index];
        const { line, tone } = CONNECTION[connection];
        const track = bounds.width - 24;
        return (
          <Node
            key={index}
            bounds={bounds}
            title={`CONNECTION ${index + 1}`}
            lines={[line]}
            tone={tone}
          >
            {connection === "scan" && (
              <>
                <Label
                  x={bounds.x + bounds.width - 12}
                  y={bounds.y + 25}
                  align="end"
                >
                  30+ s
                </Label>
                <rect
                  className="pool-scan-track"
                  x={bounds.x + 12}
                  y={bounds.y + bounds.height - 10}
                  width={track}
                  height={4}
                />
                <rect
                  className="pool-scan-progress"
                  x={bounds.x + 12}
                  y={bounds.y + bounds.height - 10}
                  width={track * (0.08 + state.heldFor[index] * 0.16)}
                  height={4}
                />
              </>
            )}
          </Node>
        );
      })}
    </SvgScene>
  );
}
