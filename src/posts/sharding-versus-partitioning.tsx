import { Switch } from "~/pieces";
import {
  centerOf,
  Ground,
  middle,
  more,
  Packet,
  pathOf,
  prompt,
  Row,
  Spot,
  Stage,
  Table,
  Tile,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/** The orders, in three parts. Both designs cut them at the same accounts. */
const parts = [
  { range: "1–299", rows: ["120 paid", "207 late", "288 paid"] },
  { range: "300–699", rows: ["350 paid", "481 late", "481 paid"] },
  { range: "700–999", rows: ["702 late", "815 paid", "990 paid"] },
];
const all = [0, 1, 2];

/** What the query looks for, and the parts that can have it. */
const queries = {
  named: {
    lines: [`${prompt}SELECT * FROM orders`, `${more}WHERE account = 481;`],
    answer: "2 rows in set",
    text: "481",
    matches: (row: string) => row.startsWith("481"),
    needs: [1],
    says: "With the key, both designs read one part of three.",
  },
  open: {
    lines: [`${prompt}SELECT * FROM orders`, `${more}WHERE status = 'late';`],
    answer: "3 rows in set",
    text: "late",
    matches: (row: string) => row.endsWith("late"),
    needs: all,
    says: "Without the key, both read everything: one server alone, or all three.",
  },
};

type Place =
  | "sql"
  | "app"
  | "server"
  | "router"
  | "parts"
  | "servers"
  | `part ${number}`
  | `shard ${number}`;
interface State extends Live<Place> {
  named: boolean;
  /** The partitions, and the shards, that were read. */
  read: Readonly<Record<"part" | "shard", readonly number[]>>;
  /** Whether the query has reached the one server, and the router. */
  asked: Readonly<Record<"server" | "router", boolean>>;
}
const done: State = {
  lines: [...queries.named.lines, queries.named.answer, prompt],
  flights: [],
  busy: false,
  focus: null,
  says: queries.named.says,
  named: true,
  read: { part: [1], shard: [1] },
  asked: { server: true, router: true },
};
const fresh: State = {
  ...done,
  lines: [prompt],
  says: "The same orders, in two designs.",
  read: { part: [], shard: [] },
  asked: { server: false, router: false },
};

function useQueries() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const ask = (named: boolean) =>
    run(async ({ type, print, send, look, pause }) => {
      const query = queries[named ? "named" : "open"];
      const { text, needs } = query;
      const mark = (kind: "part" | "shard", n: number) => {
        const { read } = now.current;
        set({ read: { ...read, [kind]: [...read[kind], n] } });
      };
      set({ ...fresh, named, busy: true });
      set({
        focus: "sql",
        says: named
          ? "This query names an account, and the orders are divided by account."
          : "This query doesn’t say which account.",
      });
      for (const [i, line] of query.lines.entries()) {
        const start = i ? more : prompt;
        if (i) print(start);
        await type(line.slice(start.length), start);
      }
      await pause(900);

      set({ says: "Partitions: one server has all three parts." });
      await send("sql", "server", text, { ms: 1500 });
      set({ asked: { server: true, router: false } });
      await pause(700);
      for (const n of needs) {
        await send("server", `part ${n}`, text, { ms: named ? 1300 : 900 });
        mark("part", n);
      }
      await look(
        named ? "part 1" : "parts",
        named
          ? "It reads only p1. No other partition can have account 481."
          : "It has to read every partition itself.",
        2600,
      );

      set({ says: "Shards: a router stands in front of three servers." });
      await send("app", "router", text, { ms: 1300 });
      set({ asked: { server: true, router: true } });
      await pause(700);
      const servers = needs.map(async (n) => {
        await send("router", `shard ${n}`, text, {
          ms: 1700,
          focus: named ? `shard ${n}` : "servers",
        });
        mark("shard", n);
      });
      await Promise.all(servers);
      await look(
        named ? "shard 1" : "servers",
        named
          ? "It asks only the second server. The others don’t do anything."
          : "It has to ask every server.",
        2600,
      );
      print(query.answer, prompt);
      set({ focus: null, says: query.says });
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, ask, again, play: () => void ask(true), stop };
}

interface Layout {
  width: number;
  height: number;
  /** The one server, with its optimizer and its partitions. */
  one: { server: Box; optimizer: Box; parts: readonly Box[] };
  /** The router, and the three servers with a shard each. */
  three: { router: Box; servers: readonly Box[]; shards: readonly Box[] };
  /** How a query gets to the optimizer, and to the router. */
  asks: readonly [Point, Point];
  /** Where the names of the two designs are. */
  names: readonly [Point, Point];
}
const across = (box: Box, step: number) =>
  all.map((n) => ({ ...box, x: box.x + n * step }));
const wide: Layout = {
  width: 644,
  height: 212,
  one: {
    server: { x: 0, y: 24, w: 310, h: 188 },
    optimizer: { x: 113, y: 36, w: 84, h: 28 },
    parts: across({ x: 8, y: 120, w: 94, h: 84 }, 100),
  },
  three: {
    router: { x: 447, y: 36, w: 84, h: 28 },
    servers: across({ x: 334, y: 90, w: 98, h: 122 }, 106),
    shards: across({ x: 340, y: 120, w: 86, h: 84 }, 106),
  },
  asks: [
    [155, 0],
    [489, 0],
  ],
  names: [
    [2, 14],
    [336, 14],
  ],
};
const narrow: Layout = {
  width: 342,
  height: 386,
  one: {
    server: { x: 0, y: 22, w: 342, h: 162 },
    optimizer: { x: 129, y: 32, w: 84, h: 28 },
    parts: across({ x: 8, y: 92, w: 104, h: 84 }, 111),
  },
  three: {
    router: { x: 129, y: 206, w: 84, h: 28 },
    servers: across({ x: 0, y: 264, w: 108, h: 122 }, 117),
    shards: across({ x: 6, y: 294, w: 96, h: 84 }, 117),
  },
  asks: [
    [171, 0],
    [342, 220],
  ],
  names: [
    [2, 13],
    [2, 225],
  ],
};

function Designs({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, named, read, asked } = state;
  const { one, three } = l;
  const { matches } = queries[named ? "named" : "open"];
  /** Down to the top of a sheet or a server. */
  const down = (from: Box, box: Box): Point[] => {
    const [x, y] = [middle(from), from.y + from.h];
    const lane = (y + box.y) / 2;
    return [
      [x, y],
      [x, lane],
      [middle(box), lane],
      [middle(box), box.y],
    ];
  };
  const ways = {
    part: one.parts.map((box) => down(one.optimizer, box)),
    shard: three.servers.map((box) => down(three.router, box)),
  };
  const wayOf = (from: Place, to: Place): Point[] => {
    if (from === "sql") return [l.asks[0], centerOf(one.optimizer)];
    if (from === "app") return [l.asks[1], centerOf(three.router)];
    const [kind, n] = to.split(" ") as ["part" | "shard", string];
    return ways[kind][Number(n)]!;
  };
  const trips = flights.map(({ from, to, ...rest }) => ({
    ...rest,
    key: `${from} ${to}`,
    points: wayOf(from, to),
  }));
  const around = (boxes: readonly Box[]): Box => {
    const [a, b] = [boxes[0]!, boxes.at(-1)!];
    return { ...a, w: b.x + b.w - a.x };
  };
  const spots: Partial<Record<Place, Box>> = {
    server: one.server,
    router: three.router,
    parts: around(one.parts),
    servers: around(three.servers),
  };
  const boxOf = (place: Place) => {
    const [kind, n] = place.split(" ");
    return (
      spots[place] ??
      { part: one.parts, shard: three.servers }[kind!]?.[Number(n)] ??
      null
    );
  };
  /** A part with its rows. Those that nobody has to read are pale. */
  const content = (
    kind: "part" | "shard",
    box: Box,
    name: string,
    n: number,
  ) => (
    <g key={n}>
      <Table box={box} name={name} />
      {parts[n]!.rows.map((row, i) => (
        <Row
          key={row}
          box={box}
          line={i}
          text={row}
          hot={read[kind].includes(n) && matches(row)}
          dim={read[kind].length > 0 && !read[kind].includes(n)}
          small
        />
      ))}
    </g>
  );
  return (
    <>
      {["Partitions", "Shards"].map((name, i) => (
        <text
          key={name}
          className="title"
          data-ink
          x={l.names[i]![0]}
          y={l.names[i]![1]}
        >
          {name}
        </text>
      ))}
      <Ground box={one.server} name="One server" />
      {three.servers.map((box, n) => (
        <Ground key={n} box={box} name={`Server ${n + 1}`} />
      ))}
      {(["part", "shard"] as const).map((kind) =>
        // Those that the query took are on top.
        [...all]
          .sort((a, b) => +read[kind].includes(a) - +read[kind].includes(b))
          .map((n) => (
            <path
              key={`${kind} ${n}`}
              className={read[kind].includes(n) ? "lit" : "wire"}
              d={pathOf(ways[kind][n]!)}
            />
          )),
      )}
      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      <Tile box={one.optimizer} read={asked.server}>
        optimizer
      </Tile>
      {one.parts.map((box, n) =>
        content("part", box, `p${n} ${parts[n]!.range}`, n),
      )}
      <Tile box={three.router} read={asked.router}>
        router
      </Tile>
      {three.shards.map((box, n) => content("shard", box, parts[n]!.range, n))}
      <Spot box={focus && boxOf(focus)} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} w={44} />
      ))}
    </>
  );
}

/** One query, on one server with partitions and on three servers with shards. */
export function Split() {
  const { ask, ...live } = useQueries();
  return (
    <Stage<Place, State, Layout>
      label="The same orders in two designs. On the left, one server has three partitions. On the right, a router stands before three servers with one shard each."
      live={live}
      layouts={{ wide, narrow }}
      rows={4}
      draw={(l) => <Designs l={l} state={live.state} />}
    >
      <Switch
        label="The query names the account"
        on={live.state.named}
        onChange={(on) => void ask(on)}
      />
    </Stage>
  );
}
