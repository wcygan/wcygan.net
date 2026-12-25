import { Button } from "~/pieces";
import {
  close,
  Ground,
  lineOf,
  Log,
  Packet,
  pathOf,
  Row,
  Spot,
  Stage,
  Table,
  Trail,
  useServer,
  Wire,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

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

type Machine = "primary" | "replica";
type Place = "sql" | `${Machine} ${"page" | "log"}`;
/** How many writes have come this far. */
interface Far {
  changed: number;
  logged: number;
  received: number;
  applied: number;
}
interface State extends Live<Place>, Far {
  /** Someone is typing, so nobody else can. */
  typing: boolean;
}
const names = { primary: "primary> ", replica: "replica> " };
const continued = "      -> ";
const update = (n: number) =>
  [
    `UPDATE users SET plan = '${write(n).plan}'`,
    `WHERE id = ${write(n).id};`,
  ] as const;
const select = (n: number) =>
  ["SELECT plan FROM users", `WHERE id = ${write(n).id};`] as const;

const all = (n: number): Far => ({
  changed: n,
  logged: n,
  received: n,
  applied: n,
});
/** What both servers have before the first write that a reader sees. */
const known = 6;
const fresh: State = {
  ...all(known),
  lines: [names.primary],
  flights: [],
  busy: false,
  typing: false,
  focus: null,
  says: "Both servers have the same 6 writes.",
};
/** What there is to see before anything moves. */
const behind: State = {
  ...all(known + 1),
  applied: known,
  lines: [
    names.primary + update(7)[0],
    continued + update(7)[1],
    "Query OK, 1 row affected",
    names.replica + select(7)[0],
    continued + select(7)[1],
    write(4).plan,
  ],
  flights: [],
  busy: false,
  typing: false,
  focus: "replica log",
  says: "The write has arrived but isn’t applied yet, so this read got the old plan.",
};

function useServers() {
  const { state, now, set, run, aside, stop } = useServer<Place, State>(behind);

  /** Reads what the last write changed. Nothing else happens in the meantime. */
  const read = () =>
    aside(async ({ type, print, look }) => {
      const { busy, focus, says, changed, applied } = now.current;
      const [columns, where] = select(changed);
      set({
        typing: true,
        focus: "sql",
        says: busy
          ? "Meanwhile, someone reads."
          : "Someone reads from the replica.",
      });
      const last = now.current.lines.at(-1)!;
      if (/^\w+> $/.test(last)) set({ lines: now.current.lines.slice(0, -1) });
      print(names.replica);
      await type(columns, names.replica);
      print(continued);
      await type(where, continued);
      const had = tableAt(applied)[changed % users.length]!;
      print(write(had).plan);
      const { id } = write(changed);
      if (had === changed)
        await look("replica page", `The replica has user ${id}’s new plan.`, 0);
      else {
        await look("replica page", "The replica still has the old plan.", 2600);
        // The write goes on from where it was.
        if (busy) set({ focus, says });
      }
      set({ typing: false });
    });

  const apply = (n: number) =>
    run(async ({ send, look }) => {
      set({ typing: false });
      await send("replica log", "replica page", textOf(n), { ms: 2200 });
      set({ applied: n });
      await look("replica page", "Now both have the same data again.", 0);
    });

  /** Sends one write to the primary, and follows it to the replica. */
  const change = (reading = false) =>
    run(async ({ calm, type, print, send, look }) => {
      const n = now.current.changed + 1;
      const [plan, where] = update(n);
      set({ typing: true, lines: [names.primary] });
      await look("sql", "The app sends a write to the primary.", 700);
      await type(plan, names.primary);
      print(continued);
      await type(where, continued);
      await send("sql", "primary page", textOf(n), { ms: 1300 });
      set({ changed: n });
      await look("primary page", "The row changes there first.");
      await send("primary page", "primary log", textOf(n), { ms: 1500 });
      set({ logged: n });
      await look("primary log", `The binary log records it, as write ${n}.`);
      print("Query OK, 1 row affected");
      set({ typing: false });
      await look("sql", "For the app, the write is done.");
      set({ says: "But a copy still has to travel to the replica." });
      const go = (part: readonly [number, number]) =>
        send("primary log", "replica log", `write ${n}`, {
          ms: 5600 * (part[1] - part[0]),
          part,
        });
      if (reading && !calm) {
        await go([0, 0.5]);
        await read();
        await go([0.5, 1]);
      } else await go([0, 1]);
      set({ received: n });
      await look(
        "replica log",
        "It has arrived, but a read would still get the old plan.",
        calm ? 0 : 3200,
      );
      // Without movement, this is the moment to try a read.
      if (!calm) await apply(n);
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return {
    state,
    change,
    apply,
    read,
    again,
    play: () => void change(true),
    stop,
  };
}

/** How many writes each log has room for. */
const rows = 3;
interface Server {
  ground: Box;
  page: Box;
  log: Box;
}
type Way = readonly Point[];
interface Layout {
  width: number;
  height: number;
  primary: Server;
  replica: Server;
  /** To each place, from the one before it. */
  ways: Record<Exclude<Place, "sql">, Way>;
  /** What shows from one sheet to the next. */
  wires: readonly Way[];
  /** Where the name of the network ends. */
  network: Point;
}
const wide: Layout = {
  width: 644,
  height: 250,
  primary: {
    ground: { x: 0, y: 0, w: 220, h: 250 },
    page: { x: 8, y: 30, w: 204, h: 94 },
    log: { x: 8, y: 148, w: 204, h: 94 },
  },
  replica: {
    ground: { x: 424, y: 0, w: 220, h: 250 },
    page: { x: 432, y: 30, w: 204, h: 94 },
    log: { x: 432, y: 148, w: 204, h: 94 },
  },
  ways: {
    "primary page": [
      [110, 0],
      [110, 84],
    ],
    "primary log": [
      [110, 84],
      [110, 124],
      [110, 148],
      [110, 224],
    ],
    "replica log": [
      [150, 224],
      [212, 224],
      [432, 224],
      [494, 224],
    ],
    "replica page": [
      [534, 224],
      [534, 148],
      [534, 124],
      [534, 84],
    ],
  },
  wires: [
    [
      [110, 124],
      [110, 148],
    ],
    [
      [212, 224],
      [432, 224],
    ],
    [
      [534, 148],
      [534, 124],
    ],
  ],
  network: [348, 202],
};
const narrow: Layout = {
  width: 342,
  height: 326,
  primary: {
    ground: { x: 0, y: 0, w: 342, h: 132 },
    page: { x: 8, y: 30, w: 134, h: 94 },
    log: { x: 170, y: 30, w: 164, h: 94 },
  },
  replica: {
    ground: { x: 0, y: 194, w: 342, h: 132 },
    page: { x: 8, y: 224, w: 134, h: 94 },
    log: { x: 170, y: 224, w: 164, h: 94 },
  },
  ways: {
    "primary page": [
      [75, 0],
      [75, 84],
    ],
    "primary log": [
      [75, 84],
      [75, 106],
      [142, 106],
      [170, 106],
      [218, 106],
    ],
    "replica log": [
      [218, 106],
      [218, 124],
      [218, 224],
      [218, 300],
    ],
    "replica page": [
      [218, 300],
      [170, 300],
      [142, 300],
      [75, 300],
      [75, 278],
    ],
  },
  wires: [
    [
      [142, 106],
      [170, 106],
    ],
    [
      [218, 124],
      [218, 224],
    ],
    [
      [170, 300],
      [142, 300],
    ],
  ],
  network: [170, 168],
};

/**
 * What the red box goes around: the whole sheet while something is on its way
 * there, and then the line that matters.
 */
function spotOf(l: Layout, state: State, place: Place): Box | null {
  if (place === "sql") return null;
  const [server, part] = place.split(" ") as [Machine, "page" | "log"];
  const box = l[server][part];
  if (state.flights.some(({ to }) => to === place)) return box;
  return close(
    lineOf(box, part === "log" ? rows - 1 : state.changed % users.length),
  );
}

const plural = (n: number, thing: string) =>
  `${n} ${thing}${n === 1 ? "" : "s"}`;

function Servers({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, changed, logged, received, applied } = state;
  const { ways } = l;
  const trips = flights.map(({ from, to, text, at }) => ({
    key: `${from} ${to}`,
    points: ways[to as keyof typeof ways],
    text,
    at,
  }));
  const newest = (n: number) => n === changed && n > known;
  const plans = (box: Box, count: number) => (
    <>
      <Table box={box} name="users" />
      {tableAt(count).map((n, line) => (
        <Row
          key={write(n).id}
          {...{ box, line }}
          text={textOf(n)}
          hot={newest(n)}
          small
          roomy
        />
      ))}
    </>
  );
  const entry = (n: number) => `${n}: ${textOf(n)}`;
  return (
    <>
      <Ground
        box={l.primary.ground}
        name="Primary"
        note={plural(logged, "write")}
      />
      <Ground
        box={l.replica.ground}
        name="Replica"
        note={plural(applied, "write")}
      />
      {l.wires.map((points) => (
        <Wire key={pathOf(points)} points={points} />
      ))}
      <text
        className="place"
        x={l.network[0]}
        y={l.network[1]}
        textAnchor="end"
      >
        network
      </text>

      {plans(l.primary.page, changed)}
      <Log
        box={l.primary.log}
        name="Binary log"
        rows={rows}
        last={logged}
        textOf={entry}
        hot={newest}
      />
      <Log
        box={l.replica.log}
        name="Relay log"
        rows={rows}
        last={received}
        textOf={entry}
        hot={(n) => n > applied}
        dim={(n) => n <= applied}
      />
      {plans(l.replica.page, applied)}

      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      <Spot box={focus && spotOf(l, state, focus)} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} />
      ))}
    </>
  );
}

/** One write, on its way from the primary to the data of the replica. */
export function Lag() {
  const { change, apply, read, ...live } = useServers();
  const { busy, typing, received, applied } = live.state;
  const waiting = !busy && received > applied;
  return (
    <Stage<Place, State, Layout>
      label="A primary MySQL server, and a replica that gets its writes over the network"
      live={live}
      layouts={{ wide, narrow }}
      rows={6}
      draw={(l) => <Servers l={l} state={live.state} />}
    >
      <Button
        room="Send a write"
        working={busy}
        onClick={() => void (waiting ? apply(received) : change())}
      >
        {waiting ? "Apply it" : "Send a write"}
      </Button>
      <Button kind="other" working={typing} onClick={() => void read()}>
        Read from the replica
      </Button>
    </Stage>
  );
}
