import { Check } from "~/pieces/screen";
import { Switch } from "~/pieces";
import {
  bendOf,
  close,
  fallOf,
  middle,
  more,
  prompt,
  Row,
  Spots,
  Stage,
  Table,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import { Connector, Flows, System } from "~/pieces/systems";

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
    matches: (row: string) => row.startsWith("481"),
    needs: [1],
    says: "Each design reads the middle range and skips the other two.",
  },
  open: {
    lines: [`${prompt}SELECT * FROM orders`, `${more}WHERE status = 'late';`],
    answer: "3 rows in set",
    matches: (row: string) => row.endsWith("late"),
    needs: all,
    says: "Both designs check all three ranges. Only the sharded query needs three servers.",
  },
};

type Kind = "part" | "shard";
/** Where the query goes. Each way is named after its end. */
type Way = "server" | "router" | `shard ${number}`;
type Place = "sql" | Way | `part ${number}` | "parts" | "servers";
interface State extends Live<Place> {
  named: boolean;
  /** How far the query is on each way, from 0 to 1. */
  gone: Readonly<Partial<Record<Way, number>>>;
  /** Only decide which ranges to skip once MySQL or the router has seen the query. */
  plan: Record<Kind, boolean>;
  scan: { kind: Kind; ns: readonly number[]; at: number } | null;
  /** The partitions, and the shards, that were read. */
  read: Readonly<Record<Kind, readonly number[]>>;
}
const done: State = {
  lines: [...queries.named.lines, queries.named.answer, prompt],
  flights: [],
  busy: false,
  focus: null,
  says: queries.named.says,
  named: true,
  gone: { server: 1, router: 1, "shard 1": 1 },
  plan: { part: true, shard: true },
  scan: null,
  read: { part: [1], shard: [1] },
};
const fresh: State = {
  ...done,
  lines: [prompt],
  says: "The same orders, in two designs.",
  gone: {},
  plan: { part: false, shard: false },
  read: { part: [], shard: [] },
};

function useQueries() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const ask = (named: boolean) =>
    run(async ({ type, print, look, pause, over }) => {
      const query = queries[named ? "named" : "open"];
      const { needs } = query;
      const go = (ms: number, ...ways: readonly Way[]) =>
        over(ms, (at) => {
          const far = Object.fromEntries(ways.map((way) => [way, at]));
          set({ gone: { ...now.current.gone, ...far } });
        });
      const scan = async (kind: Kind, ns: readonly number[]) => {
        await over(1350, (at) => set({ scan: { kind, ns, at } }));
        const { read } = now.current;
        set({ scan: null, read: { ...read, [kind]: [...read[kind], ...ns] } });
      };
      set({ ...fresh, named, busy: true });
      set({
        focus: "sql",
        says: named
          ? "Both designs group orders by account. This query names account 481."
          : "A late order could belong to any account.",
      });
      for (const [i, line] of query.lines.entries()) {
        const start = i ? more : prompt;
        if (i) print(start);
        await type(line.slice(start.length), start);
      }
      await pause(540);
      set({
        focus: null,
        says: "MySQL checks which partitions can contain a match.",
      });
      await go(1050, "server");
      set({ plan: { part: true, shard: false } });
      await look(
        "server",
        named
          ? "Account 481 falls in p1. MySQL skips p0 and p2."
          : "A late order can be in any partition. MySQL checks all three.",
        1550,
      );
      for (const n of needs) {
        set({
          focus: `part ${n}`,
          says: `MySQL reads p${n}, the orders for accounts ${parts[n]!.range}.`,
        });
        await scan("part", [n]);
      }
      await look(
        named ? "part 1" : "parts",
        named
          ? "Both orders for account 481 are in p1."
          : "Each partition has one late order.",
        1560,
      );
      set({
        focus: null,
        says: "With shards, the router decides which servers to ask.",
      });
      await go(1050, "router");
      set({ plan: { part: true, shard: true } });
      await look(
        "router",
        named
          ? "Only Server 2 owns account 481. The router skips Servers 1 and 3."
          : "The router sends the query to all three servers.",
        1760,
      );
      set({ focus: null });
      await go(1100, ...needs.map((n): Way => `shard ${n}`));
      set({
        focus: named ? "shard 1" : "servers",
        says: named
          ? "Server 2 reads the orders for account 481."
          : "All three servers look for late orders at the same time.",
      });
      await scan("shard", needs);
      await pause(1150);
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
  /** The one server, and its table with all partitions. */
  server: Box;
  table: Box;
  router: Box;
  /** The three servers, with a table each. */
  servers: readonly Box[];
  tables: readonly Box[];
  /** How the query gets to the one server, and to the router. */
  asks: Readonly<Record<"server" | "router", readonly Point[]>>;
  /** Where the names of the two designs are. */
  names: readonly [Point, Point];
}
const across = (box: Box, step: number) =>
  all.map((n) => ({ ...box, x: box.x + n * step }));
const wide: Layout = {
  width: 644,
  height: 288,
  server: { x: 1, y: 114, w: 300, h: 173 },
  table: { x: 10, y: 163, w: 282, h: 110 },
  router: { x: 465.5, y: 24, w: 44, h: 42 },
  servers: across({ x: 333, y: 114, w: 97, h: 173 }, 106),
  tables: across({ x: 339, y: 163, w: 85, h: 110 }, 106),
  asks: {
    server: [
      [151, -12],
      [151, 114],
    ],
    router: [
      [487.5, -12],
      [487.5, 24],
    ],
  },
  names: [
    [2, 16],
    [334, 16],
  ],
};
const narrow: Layout = {
  width: 342,
  height: 466,
  server: { x: 24, y: 24, w: 317, h: 173 },
  table: { x: 34, y: 73, w: 297, h: 110 },
  router: { x: 151, y: 214, w: 40, h: 40 },
  servers: across({ x: 1, y: 292, w: 106, h: 173 }, 117),
  tables: across({ x: 7, y: 341, w: 94, h: 110 }, 117),
  asks: {
    server: [
      [182.5, -12],
      [182.5, 24],
    ],
    router: bendOf([
      [8, -12],
      [8, 234],
      [151, 234],
    ]),
  },
  names: [
    [26, 13],
    [26, 221],
  ],
};

function Designs({ l, state }: { l: Layout; state: State }) {
  const { focus, named, gone, read } = state;
  const { server, table, router, servers, tables, asks } = l;
  const { matches, needs } = queries[named ? "named" : "open"];
  const at = (way: Way) => {
    const t = gone[way];
    return t && t < 1 ? [t] : [];
  };
  const partitions = across({ ...table, w: table.w / 3 }, table.w / 3);
  /** Down from the router, where all three have the same stem. */
  const [x, y] = [middle(router), router.y + router.h];
  const ways: Readonly<Record<Way, readonly Point[]>> = {
    ...asks,
    ...Object.fromEntries(
      servers.map((box, n) => [
        `shard ${n}`,
        fallOf([x, y], [middle(box), box.y], 8),
      ]),
    ),
  };
  const around = (boxes: readonly Box[]): Box => {
    const [a, b] = [boxes[0]!, boxes.at(-1)!];
    return { ...a, w: b.x + b.w - a.x };
  };
  const spots: Partial<Record<Place, Box>> = {
    server,
    router: close(router),
    parts: table,
    servers: around(servers),
    ...Object.fromEntries([
      ...partitions.map((box, n) => [`part ${n}`, close(box)]),
      ...servers.map((box, n) => [`shard ${n}`, box]),
    ]),
  };
  const rows = (kind: Kind, box: Box, n: number) => {
    const planned = state.plan[kind];
    const skipped = planned && !needs.includes(n);
    const finished = read[kind].includes(n);
    const scan = state.scan;
    const progress =
      scan?.kind === kind && scan.ns.includes(n) ? scan.at : null;
    const status = !planned
      ? ""
      : skipped
        ? "Skipped"
        : finished
          ? "Read"
          : progress === null
            ? "Selected"
            : "Reading";
    const cx = middle(box),
      y = box.y + box.h - 13;
    return (
      <g data-range={kind} data-status={status}>
        {parts[n]!.rows.map((row, line) => (
          <Row
            key={row}
            {...{ box, line }}
            text={row}
            hot={
              (finished ||
                (progress !== null &&
                  progress * parts[n]!.rows.length > line)) &&
              matches(row)
            }
            dim={skipped}
            small
          />
        ))}
        <path className="rule" d={`M${box.x + 6} ${y - 12}h${box.w - 12}`} />
        {progress !== null && (
          <path
            className="wire"
            data-lit
            d={`M${box.x + 6} ${y - 12}h${(box.w - 12) * progress}`}
          />
        )}
        {finished && <Check x={cx - 18} y={y + 1} />}
        <text
          className={finished ? "typed" : "tick"}
          data-hot={progress !== null || undefined}
          data-small
          x={cx + (finished ? 10 : 0)}
          y={y + 5}
          textAnchor="middle"
        >
          {status || "—"}
        </text>
      </g>
    );
  };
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
      <Flows
        lines={(Object.keys(ways) as Way[]).map((way) => ({
          points: ways[way],
          lit: gone[way],
          events: at(way),
          trace: true,
          bare: true,
          off:
            state.plan.shard &&
            way.startsWith("shard") &&
            !needs.some((n) => way === `shard ${n}`),
        }))}
      />

      <System kind="database" name="One server" box={server} />
      <Table box={table} />
      {partitions.map((box, n) => (
        <g key={n}>
          <Table box={box} name={`p${n} ${parts[n]!.range}`} />
          {rows("part", box, n)}
          {n > 0 && <path className="cut" d={`M${box.x} ${box.y}v${box.h}`} />}
        </g>
      ))}

      <Connector
        name="Router"
        work="fork"
        toward="down"
        box={router}
        label="right"
      />
      {servers.map((box, n) => (
        <g key={n}>
          <System kind="database" name={`Server ${n + 1}`} box={box} />
          <Table box={tables[n]!} name={parts[n]!.range} />
          {rows("shard", tables[n]!, n)}
        </g>
      ))}
      <Spots focus={focus} boxes={spots as Record<string, Box>} />
    </>
  );
}

/** One query, on one server with partitions and on three servers with shards. */
export function Split() {
  const { ask, ...live } = useQueries();
  return (
    <Stage<Place, State, Layout>
      label={`The same orders in two designs. One server holds three partitions. A router selects shards on three servers. ${live.state.named ? "Account 481 needs only partition p1 and the shard on Server 2." : "All three ranges can have late orders."}`}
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
