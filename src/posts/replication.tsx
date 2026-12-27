import { Button } from "~/pieces";
import { Check, Screen } from "~/pieces/screen";
import {
  close,
  lineOf,
  Log,
  Row,
  Spots,
  Stage,
  Table,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
  middle,
} from "~/pieces/server";
import {
  effectsOf,
  wayOf,
  Flows,
  mover,
  System,
  type Going,
} from "~/pieces/systems";

const users = [41, 42, 43];
/** Every write moves one user to the other plan, and each has its turn. */
const write = (n: number) => ({
  id: users[n % users.length]!,
  plan: Math.floor(n / users.length) % 2 ? "free" : "pro",
});
const textOf = (n: number) => `${write(n).id} '${write(n).plan}'`;
/** The table after so many writes. */
const tableAt = (count: number) =>
  users.map((_, i) => {
    let n = count;
    while (n % users.length !== i) n -= 1;
    return n;
  });

type Server = "Primary" | "Replica";
type Way = "users" | "log" | "relay" | "copy";
type Place = Way | "answer";
interface Operation {
  time: number;
  server: Server;
  action: "UPDATE" | "SELECT" | "Apply";
  result?: string;
}
interface State extends Live<Place> {
  target: number;
  changed: number;
  logged: number;
  received: number;
  applied: number;
  history: readonly Operation[];
  events: readonly Going<Way>[];
  /** A query or reply travels independently of the copy between the logs. */
  client: { at: number; reply?: string } | null;
  reading: boolean;
}
const known = 6;
const fresh: State = {
  target: known + 1,
  changed: known,
  logged: known,
  received: known,
  applied: known,
  history: [],
  events: [],
  client: null,
  reading: false,
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "Both servers have the same data.",
};
const behind: State = {
  ...fresh,
  changed: 7,
  logged: 7,
  received: 7,
  history: [
    { time: 1, server: "Primary", action: "UPDATE", result: "Query OK" },
    { time: 2, server: "Primary", action: "SELECT", result: write(7).plan },
    { time: 3, server: "Replica", action: "SELECT", result: write(4).plan },
  ],
  focus: "copy",
  says: "The replica has write 7 in its log. Its table still says free.",
};
function useServers() {
  const { state, now, set, run, aside, stop } = useServer<Place, State>(behind);
  const internal = mover<Place, Way, State>(set, {
    users: 0,
    log: 780,
    relay: 2420,
    copy: 1010,
  });
  const begin = (server: Server, action: Operation["action"]) => {
    const { history } = now.current;
    const time = (history.at(-1)?.time ?? 0) + 1;
    set({ history: [...history.slice(-4), { time, server, action }] });
    return time;
  };
  const finish = (result: string) => {
    const { history } = now.current;
    set({
      history: [...history.slice(0, -1), { ...history.at(-1)!, result }],
      client: null,
      focus: "answer",
    });
  };
  const travel = async ({ over }: Tools<Place>, reply?: string) => {
    const duration = 960;
    set({ focus: null, client: { reply, at: 0 } });
    await over(duration, (t) => set({ client: { reply, at: t } }));
    if (reply) finish(reply);
    else set({ client: null });
  };
  const select = async (tools: Tools<Place>, server: Server) => {
    const { changed, applied } = now.current;
    set({ target: changed });
    const time = begin(server, "SELECT");
    set({
      says: `At t${time}, the app reads user ${write(changed).id} from the ${server.toLowerCase()}.`,
    });
    await travel(tools);
    const primary = server === "Primary";
    const n = primary ? changed : tableAt(applied)[changed % users.length]!;
    const value = write(n).plan;
    await tools.look(
      primary ? "users" : "copy",
      n === changed
        ? `The ${server.toLowerCase()} has the new plan, ${value}.`
        : `The replica still has the old plan, ${value}.`,
      800,
    );
    await travel(tools, value);
  };
  // A manual read holds the replication clock, including any write in flight.
  const read = (server: Server) =>
    aside(async (tools) => {
      const { busy, focus, says } = now.current;
      set({ reading: true });
      await select(tools, server);
      await tools.pause(740);
      set({ reading: false, ...(busy ? { focus, says } : {}) });
    });
  const apply = async (tools: Tools<Place>) => {
    const n = now.current.received;
    const t = begin("Replica", "Apply");
    await internal(
      tools,
      `At t${t}, the replica applies write ${n} to its table.`,
      ["relay", "copy"],
      { to: "copy", there: { applied: n } },
    );
    finish(write(n).plan);
  };
  const change = () =>
    run(async (tools) => {
      const n = now.current.changed + 1;
      set({ history: [], events: [], target: n, reading: true });
      begin("Primary", "UPDATE");
      set({
        says: `At t1, the app changes user ${write(n).id}’s plan to ${write(n).plan}.`,
      });
      await travel(tools);
      set({ changed: n });
      await internal(tools, null, ["users", "log"], {
        to: "log",
        there: { logged: n },
      });
      set({ says: "The primary commits the write and replies to the app." });
      await travel(tools, "Query OK");
      await tools.pause(750);
      // The primary can answer a read while the replica copies the binary log.
      await Promise.all([
        internal(tools, null, ["log", null], {
          to: "relay",
          there: { received: n },
        }),
        select(tools, "Primary"),
      ]);
      set({ reading: false });
      await tools.look(
        "relay",
        "The relay log has the write. The replica’s table is still a write behind.",
        2000,
      );
      if (tools.calm) return;
      set({ reading: true });
      await select(tools, "Replica");
      set({ reading: false });
      await tools.pause(1350);
      set({ reading: true });
      await apply(tools);
      await tools.pause(480);
      await select(tools, "Replica");
      set({
        reading: false,
        says: `Both servers now return ${write(n).plan} for user ${write(n).id}.`,
      });
    });
  const press = () =>
    void (now.current.received > now.current.applied
      ? run(async (tools) => {
          set({ reading: true });
          await apply(tools);
          set({
            reading: false,
            says: "Both servers have the same data again.",
          });
        })
      : change());
  return {
    state,
    read,
    press,
    play: () => void change(),
    stop,
    again: () => {
      stop();
      set(fresh);
    },
  };
}

const rows = 2;
interface Layout {
  width: number;
  height: number;
  side: number;
}
const wide = { width: 644, height: 506, side: 241 };
const narrow = { width: 342, height: 506, side: 151 };

function App({
  width,
  side,
  state,
}: {
  width: number;
  side: number;
  state: State;
}) {
  const last = state.history.at(-1);
  const { id, plan } = write(state.target);
  const query =
    last?.action === "SELECT"
      ? `SELECT plan FROM users WHERE id=${id};`
      : last?.action === "Apply"
        ? `Apply relay log entry ${state.received}`
        : `UPDATE users SET plan='${plan}' WHERE id=${id};`;
  const lanes = (["Primary", "Replica"] as const).map((server) => {
    const center = server === "Primary" ? 1 + side / 2 : width - 1 - side / 2;
    const active = last?.server === server ? state.client : null;
    const reply = active?.reply;
    const offset = side > 200 ? 64 : 48;
    // Follow the curved lid at the point where the arrow meets it.
    const tip =
      235 + 10 * (1 - Math.sqrt(1 - ((2 * offset) / side) ** 2)) - 2.5;
    const left = center - offset,
      right = center + offset;
    const moving = active ? wayOf(active.at) : 0;
    const history = state.history.filter(
      (r) => r.server === server && r.action !== "Apply",
    );
    return (
      <g key={server} data-server={server}>
        <Flows
          lines={[
            {
              points: [
                [left, 169],
                [left, tip],
              ],
              bare: true,
              trace: true,
              lit: history.some((r) => r.result) ? 1 : 0,
              events: active && !reply ? [active.at] : [],
            },
            {
              points: [
                [right, tip + 2],
                [right, 171.5],
              ],
              bare: true,
              trace: true,
              second: true,
              lit: history.some((r) => r.result) ? 1 : 0,
              events: reply ? [active!.at] : [],
            },
          ]}
        />
        {active && last && (
          <text
            className="etched"
            data-travel
            x={center}
            y={reply ? 221 - 32 * moving : 189 + 32 * moving}
          >{`t${last.time} ${reply ?? last.action}`}</text>
        )}
      </g>
    );
  });
  return (
    <>
      {lanes}
      <Screen
        box={{ x: 0, y: 0, w: width, h: 169 }}
        title={`App · user ${id}`}
        note="Time ↓"
      />
      <text className="typed" data-small x={15} y={49}>
        {query}
      </text>
      <path className="rule" d={`M15 59H${width - 15}`} />
      {state.history.map(({ time, server, action, result }, i) => {
        const y = 78 + i * 20;
        return (
          <g key={time} data-op={action}>
            <text
              className="tick"
              data-hot={last?.time === time || undefined}
              x={16}
              y={y}
            >
              t{time}
            </text>
            <text className="tick" x={Math.round(width * 0.155)} y={y}>
              {server}
            </text>
            <text
              className="typed"
              data-small
              x={Math.round(width * 0.39)}
              y={y}
            >
              {action === "UPDATE"
                ? `UPDATE '${plan}'`
                : action === "Apply"
                  ? `Apply #${state.received}`
                  : "SELECT plan"}
            </text>
            <text
              className="tick"
              data-second
              data-result
              x={width - 19}
              y={y}
              textAnchor="end"
            >
              {result ?? "…"}
            </text>
          </g>
        );
      })}
      {state.history.map(
        ({ time, result }, i) =>
          result && (
            <Spots
              key={time}
              focus={time === last?.time ? state.focus : null}
              boxes={{
                answer: {
                  x: width - 85,
                  y: 67 + 20 * i,
                  w: 72,
                  h: 13,
                },
              }}
            />
          ),
      )}
    </>
  );
}

function Servers({
  l: { width, height, side },
  state,
}: {
  l: Layout;
  state: State;
}) {
  const { changed, applied, received, logged, events } = state;
  const { on, written, grown, entering } = effectsOf(events);
  const late = changed > applied;
  const newest = (n: number) => n === changed && changed > known;
  const first = { x: 1, y: 235, w: side, h: height - 236 };
  const second = { ...first, x: width - 1 - side };
  const usersAt = (b: Box) => ({ x: b.x + 9, y: 284, w: b.w - 18, h: 94 });
  const logAt = (b: Box) => ({ ...usersAt(b), y: 418, h: 71 });
  const usersBox = usersAt(first),
    copy = usersAt(second);
  const log = logAt(first),
    relay = logAt(second);
  const dest = (b: Box) => close(lineOf(b, state.target % users.length));
  const entry = (n: number) => `${n}: ${textOf(n)}`;
  const table = (box: Box, n: number, way: "users" | "copy") => (
    <>
      <Table
        box={box}
        name="users"
        note={way === "copy" && late ? "1 behind" : undefined}
      />
      {tableAt(n).map((version, i) => (
        <Row
          key={i}
          box={box}
          line={i}
          text={textOf(version)}
          before={textOf(tableAt(n - 1)[i]!)}
          written={version === n ? written(way) : 1}
          hot={newest(version)}
          small
          roomy
        />
      ))}
    </>
  );
  const line = (to: Way, a: Point, b: Point, used: boolean) => ({
    points: [a, b],
    events: on(to),
    trace: true,
    bare: true,
    lit: used ? 1 : 0,
  });
  const y = log.y + 54;
  return (
    <g data-busy={state.busy || state.reading || undefined}>
      <App {...{ width, side, state }} />
      <System kind="database" name="Primary" box={first} />
      <System
        kind="database"
        name="Replica"
        box={second}
        lit={entering("relay")}
      />
      {!late && applied > known && (
        <Check x={second.x + side - 21} y={second.y + 31} />
      )}
      <Flows
        lines={[
          line(
            "log",
            [middle(log), 378],
            [middle(log), 416],
            logged === changed && logged > known,
          ),
          line(
            "relay",
            [log.x + log.w, y],
            [relay.x - 2, y],
            received === changed && received > known,
          ),
          line(
            "copy",
            [middle(copy), 418],
            [middle(copy), 380],
            applied === changed && applied > known,
          ),
        ]}
      />
      <text className="etched" x={width / 2} y={y - 13}>
        #{logged}
      </text>
      {table(usersBox, changed, "users")}
      <Log
        key={changed === known ? "initial-log" : "running-log"}
        box={log}
        name="Binary log"
        rows={rows}
        {...grown(logged, "log")}
        textOf={entry}
        hot={newest}
      />
      <Log
        key={changed === known ? "initial" : "running"}
        box={relay}
        name="Relay log"
        rows={rows}
        {...grown(received, "relay")}
        textOf={entry}
        hot={(n) => n > applied}
        dim={(n) => n <= applied}
      />
      {table(copy, applied, "copy")}
      <Spots
        focus={state.focus}
        boxes={{
          users: dest(usersBox),
          copy: dest(copy),
          log: close(lineOf(log, rows - 1)),
          relay: close(lineOf(relay, rows - 1)),
        }}
      />
    </g>
  );
}

export function Lag() {
  const { read, press, ...live } = useServers();
  const { busy, reading, received, applied, history, target } = live.state;
  const waiting = !busy && received > applied;
  const steps = history
    .map(
      ({ time, action, result, server }) =>
        `t${time} ${server} ${action} ${result ?? "pending"}.`,
    )
    .join(" ");
  return (
    <Stage<Place, State, Layout>
      label={`Operations for user ${write(target).id} in time order. ${steps}`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Servers l={l} state={live.state} />}
    >
      <Button room="Apply" working={busy || reading} onClick={press}>
        {waiting ? "Apply" : "Write"}
      </Button>
      <Button
        kind="other"
        working={reading}
        onClick={() => void read("Primary")}
      >
        Read primary
      </Button>
      <Button
        kind="other"
        working={reading}
        onClick={() => void read("Replica")}
      >
        Read replica
      </Button>
    </Stage>
  );
}
