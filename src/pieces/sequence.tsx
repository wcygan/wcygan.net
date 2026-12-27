import { useMemo } from "react";
import { Button, Switch } from "./controls";
import { materials, systems } from "./tokens";
import { Check } from "./screen";
import {
  close,
  Spots,
  Stage,
  Table,
  Tile,
  useServer,
  type Box,
  type Live,
} from "./server";
import { ending, eventAt, Flows, System, type Line } from "./systems";

/** One message between two vertical lifelines in a sequence diagram. */
export const signal = (
  from: number,
  to: number,
  y: number,
  delivered: boolean,
  at: number,
  second = false,
): Line => ({
  points: [
    [from, y],
    [to, y],
  ],
  second,
  trace: true,
  bare: true,
  lit: delivered ? 1 : 0,
  events: at > 0 && at < 2 ? [at] : [],
});

/** Two writers, one row. Time runs down the page. The same condition that
 * decides whether the row changes also decides what the writer hears back. */
export interface Field {
  name: string;
  value: string;
  by?: "left" | "right";
}
export interface Update {
  from: "left" | "right";
  action: string;
  condition?: string;
  /** Before a retry, fetch this newer version from the same row. */
  reread?: number;
  /** The new row. No row means the condition didn't match. */
  row?: readonly Field[];
  /** An application may translate the row count into a reply. */
  reply?: string;
  send: string;
  result: string;
}

export interface Race {
  initial: readonly Field[];
  /** Without a separate read each writer tests the row as part of its write. */
  read?: string;
  /** Keep the version each writer read next to that writer. */
  version?: number;
  start: string;
  writes: readonly Update[];
  end: string;
  /** Which field the final sentence is about. */
  focus: string;
}

const sentAt = (story: Race, i: number) =>
  Number(!!story.read) +
  i * 2 +
  story.writes.slice(0, i + 1).filter((w) => w.reread !== undefined).length;
type Place =
  | "row"
  | "read"
  | "again"
  | `send${number}`
  | `reply${number}`
  | `field.${string}`;
interface State extends Live<Place> {
  guarded: boolean;
  /** Each message has its own line. A request and its reply take two. */
  delivered: number;
  at: number;
}
const ready = (race: Race, guarded: boolean): State => ({
  guarded,
  delivered: 0,
  at: 0,
  says: race.start,
  focus: race.version === undefined ? "row" : "field.version",
  lines: [],
  flights: [],
  busy: false,
});
function useWrites(initial: boolean, stories: readonly [Race, Race]) {
  const race = stories[initial ? 1 : 0];
  const { state, run, set, stop } = useServer<Place, State>({
    ...ready(race, initial),
    delivered: sentAt(race, race.writes.length),
    says: race.end,
    focus: `field.${race.focus}`,
  });
  const play = (guarded: boolean) =>
    run(async ({ look, pause, over }) => {
      const story = stories[guarded ? 1 : 0];
      set({ ...ready(story, guarded), busy: true });
      let delivered = 0;
      const travel = async (ms: number) => {
        set({ focus: null });
        await over(ms + ending, (t) => {
          const spent = (ms + ending) * t;
          set({ at: eventAt(spent, ms) });
        });
        set({ delivered: ++delivered, at: 0 });
      };
      const tracked = story.version !== undefined;
      await pause(tracked ? 1050 : 1600);
      if (story.read) {
        await travel(tracked ? 880 : 1250);
        if (tracked) await look("read", story.start, 1050);
        else await pause(1200);
      }
      for (const [i, write] of story.writes.entries()) {
        if (write.reread !== undefined) {
          await look("field.version", write.send, 1000);
          await travel(960);
          await look("again", write.send, 1080);
        }
        await look(`send${i}`, write.send, tracked ? 1280 : 2100);
        await travel(tracked ? 930 : 1450);
        await look(
          tracked ? "field.version" : "row",
          write.result,
          tracked ? 1120 : 1450,
        );
        await travel(tracked ? 760 : 1100);
        await look(`reply${i}`, write.result, tracked ? 1250 : 1750);
      }
      await look(`field.${story.focus}`, story.end, 0);
    });
  return {
    state,
    play: () => void play(initial),
    stop,
    again: () => {
      stop();
      set(ready(race, initial));
    },
    change: (guarded: boolean) => void play(guarded),
  };
}

interface Layout {
  width: number;
  height: number;
  actorWidth: number;
  dbWidth: number;
  top: number;
}
interface Writers {
  /** Table and primary key. */
  table: string;
  id: number;
  actors: Record<"left" | "right", readonly [name: string, note: string]>;
}
const sides = ["left", "right"] as const;
const replyOf = (write: Update) =>
  [write.row ? "1 row" : "0 rows", write.reply].filter(Boolean).join(" · ");

function Diagram({
  l,
  state,
  story,
  writers,
}: {
  l: Layout;
  state: State;
  story: Race;
  writers: Writers;
}) {
  const { delivered, at, focus } = state;
  const { width, top, actorWidth, dbWidth } = l;
  const mid = width / 2;
  const sideOf = (side: "left" | "right") =>
    side === "left" ? actorWidth / 2 + 1 : width - actorWidth / 2 - 1;
  const db: Box = { x: mid - dbWidth / 2, y: 2, w: dbWidth, h: top - 2 };
  const body: Box = { x: db.x + 7, y: 48, w: db.w - 14, h: top - 65 };
  const tracked = story.version !== undefined;
  const sent = (i: number) => sentAt(story, i);
  const done = (n: number) => n < delivered || (n === delivered && at >= 1);
  let fields = story.initial;
  for (const [i, write] of story.writes.entries())
    if (done(sent(i)) && write.row) fields = write.row;
  const single = fields.length === 1;
  const valueWidth = single ? body.w - 14 : body.w / 2 - 6;
  const valueOf = (i: number): Box => ({
    x: single ? body.x + 7 : body.x + body.w - 5 - valueWidth,
    y: body.y + (single ? 27 : 5 + 28 * i),
    w: valueWidth,
    h: 25,
  });
  const boxes: Record<string, Box> = { row: close(body) };
  fields.forEach((f, i) => {
    boxes[`field.${f.name}`] = close(valueOf(i));
  });
  // A failed conditional write leaves room for a retry. With no retry
  // the two requests use the same space, so the switch stays put.
  const first = top + (story.read ? 105 : 61);
  const last = l.height - 66;
  const retryAt = story.writes.findIndex((w) => w.reread !== undefined);
  const extra = retryAt < 0 ? 0 : 56;
  const yOf = (i: number) =>
    first +
    (i * (last - first - extra)) / (story.writes.length - 1) +
    (i >= retryAt ? extra : 0);
  const visible = (i: number) => i !== retryAt || delivered >= sent(i) - 1;
  const messages: Line[] = [];
  const add = (
    n: number,
    source: number,
    target: number,
    y: number,
    second: boolean,
  ) => {
    messages.push(
      signal(source, target, y, done(n), n === delivered ? at : 0, second),
    );
  };
  if (story.read)
    for (const side of sides)
      add(0, mid, sideOf(side), top + 43, side === "right");
  for (const [i, write] of story.writes.entries()) {
    const x = sideOf(write.from),
      center = (x + mid) / 2,
      y = yOf(i);
    const second = write.from === "right";
    if (!visible(i)) continue;
    if (write.reread !== undefined) {
      add(sent(i) - 1, mid, x, y - 62, second);
      boxes.again = { x: center - 49, y: y - 89, w: 98, h: 19 };
    }
    add(sent(i), x, mid, y, second);
    if (delivered > sent(i)) add(sent(i) + 1, mid, x, y + 47, second);
    const w = Math.min(150, Math.abs(mid - x) - 17);
    const h = write.condition ? 38 : 19;
    boxes[`send${i}`] = { x: center - w / 2, y: y - 10 - h, w, h };
    boxes[`reply${i}`] = { x: center - w / 2, y: y + 18, w, h: 19 };
  }
  return (
    <>
      {sides.map((side) => {
        const [name, note] = writers.actors[side];
        const x = sideOf(side);
        const box = {
          x: x - actorWidth / 2,
          y: top - (tracked ? 92 : 64),
          w: actorWidth,
          h: tracked ? 83 : 55,
        };
        let version = done(0) ? story.version : undefined;
        if (tracked)
          for (const [i, w] of story.writes.entries())
            if (w.reread !== undefined && w.from === side && done(sent(i) - 1))
              version = w.reread;
        const copy = { x: box.x + 9, y: top - 40, w: box.w - 18, h: 23 };
        return (
          <g key={side}>
            <System kind="service" name={name} box={box} />
            <text x={x} y={box.y + 42} className="role" textAnchor="middle">
              {note}
            </text>
            {tracked && (
              <g data-snapshot={side}>
                <rect
                  x={copy.x}
                  y={copy.y}
                  width={copy.w}
                  height={copy.h}
                  rx={4}
                  fill={
                    side === "left"
                      ? materials.follow.face
                      : materials.second.face
                  }
                  opacity={version === undefined ? 0 : 1}
                />
                <text className="etched" x={x} y={copy.y + 16}>
                  {version === undefined ? "…" : `Read v${version}`}
                </text>
                <Spots
                  boxes={{ read: close(copy) }}
                  focus={
                    focus === "again" && version !== story.version
                      ? "read"
                      : focus
                  }
                />
              </g>
            )}
            <path
              className="life"
              data-off
              d={`M${x} ${box.y + box.h}V${l.height - 11}`}
            />
          </g>
        );
      })}
      <System
        kind="database"
        box={db}
        name={writers.table}
        note={`#${writers.id}`}
      />
      <Table box={body} name={single ? fields[0]!.name : undefined} />
      {fields.map(({ name, value, by }, i) => {
        const box = valueOf(i);
        return (
          <g key={name}>
            {!single && (
              <text className="name" x={body.x + 7} y={box.y + 17}>
                {name}
              </text>
            )}
            <Tile box={box} read={by === "left"} second={by === "right"}>
              {value}
            </Tile>
          </g>
        );
      })}
      <path className="life" data-off d={`M${mid} ${top}V${l.height - 11}`} />
      <Flows lines={messages} />
      {story.read &&
        sides.map((side) => (
          <text
            key={side}
            className="role"
            x={(mid + sideOf(side)) / 2}
            y={top + 31}
            textAnchor="middle"
          >
            {story.read}
          </text>
        ))}
      {story.writes.map((write, i) => {
        const x = (sideOf(write.from) + mid) / 2,
          y = yOf(i);
        if (!visible(i)) return null;
        const reply = replyOf(write);
        return (
          <g key={i}>
            {write.reread !== undefined && (
              <>
                <text
                  className="role"
                  data-leads
                  data-reread=""
                  x={x}
                  y={y - 75}
                  textAnchor="middle"
                >
                  Read version {write.reread}
                </text>
                <rect
                  rx={5}
                  x={x - 53}
                  y={y - 49}
                  width={106}
                  height={39}
                  fill={systems.database.ground}
                  stroke={systems.database.line}
                />
              </>
            )}
            <text
              className="role"
              data-leads
              x={x}
              y={y - (write.condition ? 34 : 15)}
              textAnchor="middle"
            >
              {write.action}
            </text>
            {write.condition && (
              <text className="etched" x={x} y={y - 15}>
                {write.condition}
              </text>
            )}
            {done(sent(i) + 1) && (
              <g>
                {tracked && !write.row && (
                  <path
                    data-mismatch=""
                    d={`M${x - 36} ${y + 23}l9 9m0 -9l-9 9`}
                    stroke={materials.follow.seam}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}
                {write.row && (
                  <Check x={x - reply.length * 3.6 - 3} y={y + 27} />
                )}
                <text
                  className="etched"
                  data-reply
                  x={x + (write.row ? 10 : 0)}
                  y={y + 31}
                >
                  {reply}
                </text>
              </g>
            )}
          </g>
        );
      })}
      <Spots boxes={boxes} focus={focus} />
    </>
  );
}

export function ConcurrentWrites({
  writers,
  raceOf,
  guarded,
  label,
  action,
  guard,
}: {
  writers: Writers;
  raceOf: (guarded: boolean) => Race;
  guarded: boolean;
  label: string;
  action: string;
  guard: string;
}) {
  const stories = useMemo(
    () => [raceOf(false), raceOf(true)] as const,
    [raceOf],
  );
  const { change, ...live } = useWrites(guarded, stories);
  const { state } = live;
  const story = stories[state.guarded ? 1 : 0];
  const top = story.initial.length === 1 ? 126 : 76 + story.initial.length * 28;
  const rows = Math.max(...stories.map((s) => s.writes.length));
  const height =
    top +
    89 +
    rows * 100 +
    (stories.some((s) => s.writes.some((w) => w.reread !== undefined))
      ? 38
      : 0);
  const wide: Layout = {
    width: 644,
    height,
    actorWidth: 132,
    dbWidth: 192,
    top,
  };
  const narrow: Layout = {
    width: 342,
    height,
    actorWidth: 92,
    dbWidth: 136,
    top,
  };
  return (
    <Stage<Place, State, Layout>
      label={label}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Diagram {...{ l, state, story, writers }} />}
    >
      <Button
        replays
        working={state.busy}
        onClick={() => change(state.guarded)}
      >
        {action}
      </Button>
      <Switch label={guard} on={state.guarded} onChange={change} />
    </Stage>
  );
}
