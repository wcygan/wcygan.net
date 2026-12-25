import { Button, Switch } from "~/pieces";
import {
  close,
  Ground,
  lineOf,
  Packet,
  pathOf,
  rect,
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
  type Tools,
} from "~/pieces/server";

/** The stock of five products, as it should be. It is only an example. */
const trusted = [12, 7, 31, 4, 18];
/** The one that is wrong, and how much is missing. */
const product = 3;
const [right, wrong] = [31, 13];
const missing = right - wrong;

type Place =
  | "sql"
  | "lake"
  | "differs"
  | "kafka"
  | "mysql"
  | "stock"
  | "debezium";
interface State extends Live<Place> {
  /** How many products Trino has compared. */
  compared: number;
  /** The stock of product 3 in the lake’s copy, and in MySQL. */
  copy: number;
  live: number;
  /** How many rows the last repair has changed in MySQL. */
  changed: number | null;
  /** The repair adds what is missing. Otherwise it sets the right number. */
  adds: boolean;
  /** Whether Kafka delivers the repair twice. */
  twice: boolean;
}

const start = "trino:shop> ";
const more = "         -> ";
const query = [
  "SELECT * FROM trusted",
  "EXCEPT SELECT * FROM products;",
] as const;
const typed = [start + query[0], more + query[1]];
/** What Trino prints: the rows that should be in MySQL, and aren’t. */
const answer = [
  " id | stock ",
  "----+-------",
  `  ${product} |    ${right} `,
  "(1 row)",
];

const fresh: State = {
  lines: [start],
  flights: [],
  busy: false,
  focus: null,
  says: "Every hour, a job compares the stock with data you trust.",
  compared: 0,
  copy: wrong,
  live: wrong,
  changed: null,
  adds: false,
  twice: false,
};
/** What there is to see before anything moves. */
const found: State = {
  ...fresh,
  lines: [...typed, ...answer, start],
  compared: trusted.length,
  live: right,
  changed: 1,
  focus: "differs",
  says: "Only product 3 differs, so the job sends one repair to MySQL.",
};

function useJob() {
  const { state, now, set, run, stop } = useServer<Place, State>(found);

  const deliver = async ({ send }: Tools<Place>, from: "sql" | "kafka") => {
    const { adds, live } = now.current;
    const text = adds ? `stock + ${missing}` : `stock = ${right}`;
    const ms = from === "sql" ? 2600 : 1900;
    await send(from, "mysql", text, { ms, focus: "stock" });
    const after = adds ? live + missing : right;
    set({ live: after, changed: after === live ? 0 : 1 });
  };

  /** One run of the job, from the wrong stock to the copy in the lake. */
  const work = (how: Partial<Pick<State, "adds" | "twice">>) =>
    run(async (tools) => {
      const { type, print, over, look, send } = tools;
      const { adds, twice } = { ...now.current, ...how };
      set({ ...fresh, adds, twice, busy: true });

      // Whoever wants to know more has already seen the query being typed.
      if (twice) set({ lines: typed });
      await look("sql", fresh.says, twice ? 1600 : 900);
      if (!twice) {
        await type(query[0], start);
        print(more);
        await type(query[1], more);
      }
      await look("lake", "Trino compares every product.", 300);
      await over(1500, (at) =>
        set({ compared: Math.floor(at * trusted.length) }),
      );
      print(...answer, start);
      await look(
        "differs",
        `Only product 3 differs. It should be ${right}, not ${wrong}.`,
        2300,
      );

      await look(
        "stock",
        adds
          ? `This repair adds ${missing} to the stock.`
          : `So the job sends one repair, to set the stock to ${right}.`,
        1100,
      );
      await deliver(tools, "sql");
      await look("stock", `MySQL has ${right} now, which is right.`, 1700);
      if (twice) {
        await look("kafka", "But Kafka can deliver the same repair twice.");
        await deliver(tools, "kafka");
        await look(
          "stock",
          adds
            ? `Now ${missing} was added twice, and ${now.current.live} is wrong.`
            : `It was ${right} already, so MySQL changes nothing.`,
          2400,
        );
      }

      await look("debezium", "Debezium copies the new row to the lake.", 900);
      const { live } = now.current;
      await send("mysql", "lake", `${product} ${live}`, {
        ms: 1700,
        focus: "differs",
      });
      set({ copy: live });
      // It also says what the second delivery did, to someone who didn’t see it.
      const twoTimes = adds
        ? `Adding ${missing} twice made it ${live}`
        : `Setting it to ${right} twice is still ${right}`;
      await look(
        "differs",
        !twice
          ? "The next run finds no difference."
          : live === right
            ? `${twoTimes}, so the next run finds no difference.`
            : `${twoTimes}, so the next run finds product ${product} again.`,
        0,
      );
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return {
    state,
    /** Kafka delivers the repair twice. */
    repeat: () => void work({ twice: true }),
    /** The only difference between the two is what happens the second time. */
    turn: (adds: boolean) => void work({ adds, twice: true }),
    again,
    play: () => void work({ adds: false, twice: false }),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  lake: Box;
  /** The two tables in the lake, and the one in MySQL. */
  tables: Record<"trusted" | "copy" | "live", Box>;
  mysql: Box;
  kafka: Box;
  flink: Box;
  debezium: Box;
  wires: readonly (readonly Point[])[];
  /**
   * From Trino’s answer to MySQL, from Kafka to MySQL, and from MySQL to the
   * lake. The session is above the drawing.
   */
  ways: Record<"sql" | "kafka" | "mysql", readonly Point[]>;
}
const wide: Layout = {
  width: 644,
  height: 200,
  lake: { x: 0, y: 0, w: 268, h: 200 },
  tables: {
    trusted: { x: 10, y: 30, w: 108, h: 160 },
    copy: { x: 150, y: 30, w: 108, h: 160 },
    live: { x: 502, y: 30, w: 132, h: 160 },
  },
  mysql: { x: 492, y: 0, w: 152, h: 200 },
  kafka: { x: 318, y: 45, w: 60, h: 30 },
  flink: { x: 407, y: 45, w: 56, h: 30 },
  debezium: { x: 338, y: 113, w: 84, h: 30 },
  wires: [
    [
      [289, -12],
      [289, 60],
      [318, 60],
    ],
    [
      [378, 60],
      [407, 60],
    ],
    [
      [463, 60],
      [492, 60],
    ],
    [
      [492, 128],
      [422, 128],
    ],
    [
      [338, 128],
      [268, 128],
    ],
  ],
  ways: {
    sql: [
      [122, -78],
      [289, -78],
      [289, 60],
      [568, 60],
      [568, 128],
    ],
    kafka: [
      [348, 60],
      [568, 60],
      [568, 128],
    ],
    mysql: [
      [568, 128],
      [204, 128],
    ],
  },
};
const narrow: Layout = {
  width: 342,
  height: 300,
  lake: { x: 0, y: 0, w: 186, h: 198 },
  tables: {
    trusted: { x: 8, y: 30, w: 74, h: 160 },
    copy: { x: 104, y: 30, w: 74, h: 160 },
    live: { x: 204, y: 132, w: 130, h: 160 },
  },
  mysql: { x: 196, y: 102, w: 146, h: 198 },
  kafka: { x: 239, y: 10, w: 60, h: 30 },
  flink: { x: 241, y: 56, w: 56, h: 30 },
  debezium: { x: 84, y: 215, w: 84, h: 30 },
  wires: [
    [
      [269, -12],
      [269, 10],
    ],
    [
      [269, 40],
      [269, 56],
    ],
    [
      [269, 86],
      [269, 102],
    ],
    [
      [196, 230],
      [168, 230],
    ],
    [
      [126, 215],
      [126, 198],
    ],
  ],
  ways: {
    sql: [
      [106, -78],
      [269, -78],
      [269, 230],
    ],
    kafka: [
      [269, 25],
      [269, 230],
    ],
    mysql: [
      [269, 230],
      [126, 230],
      [126, 128],
    ],
  },
};

function boxOf({ tables, ...l }: Layout, place: Place): Box | null {
  if (place === "sql") return null;
  if (place === "stock") return close(lineOf(tables.live, product));
  if (place !== "differs") return l[place];
  const [first, last] = [tables.trusted, tables.copy].map((table) =>
    lineOf(table, product),
  ) as [Box, Box];
  return close({ ...first, w: last.x + last.w - first.x });
}

/** The number at the left of the table, and its stock at the right. */
const columns = ({ w }: Box, id: string | number, stock: string | number) => {
  const room = Math.floor((w - 16) / 7.2) - String(id).length;
  return (id + String(stock).padStart(room)).replaceAll(" ", "\u00a0");
};
/** A table with the stock of every product. */
function Stock({
  box,
  name,
  value,
  hot,
  compared = 0,
}: {
  box: Box;
  name: string;
  /** The stock of product 3, which is the only one that changes. */
  value: number;
  hot: boolean;
  /** How many rows are done with, because they are equal. */
  compared?: number;
}) {
  return (
    <>
      <Table box={box} name={name} />
      <Row
        box={box}
        line={0}
        text={columns(box, "id", "stock")}
        dim
        small
        roomy
      />
      {trusted.map((stock, i) => {
        const id = i + 1;
        const follow = id === product;
        return (
          <Row
            key={id}
            box={box}
            line={id}
            text={columns(box, id, follow ? value : stock)}
            hot={follow && hot}
            dim={!follow && id <= compared}
            small
            roomy
          />
        );
      })}
    </>
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { compared, copy, live, changed, flights, focus } = state;
  const { tables } = l;
  const trips = flights.map(({ from, text, at }) => ({
    key: from,
    points: l.ways[from as keyof Layout["ways"]],
    text,
    at,
  }));
  // From the edge of one row to the edge of the other.
  const edge = tables.trusted.x + tables.trusted.w - 3;
  const between = { x: edge, w: tables.copy.x + 3 - edge };
  return (
    <>
      {l.wires.map((points) => (
        <Wire key={pathOf(points)} points={points} />
      ))}
      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      <Ground box={l.lake} name="Data lake" />
      <Ground box={l.kafka} name="Kafka" />
      <Ground box={l.flink} name="Flink" />
      <Ground box={l.debezium} name="Debezium" />
      <Ground
        box={l.mysql}
        name="MySQL"
        note={changed === null ? undefined : `Changed: ${changed}`}
      />

      <Stock
        box={tables.trusted}
        name="trusted"
        value={right}
        hot={compared >= product}
        compared={compared}
      />
      <Stock
        box={tables.copy}
        name="products"
        value={copy}
        hot={copy !== wrong}
        compared={compared}
      />
      {trusted.slice(0, compared).map((_, i) => {
        const follow = i + 1 === product;
        const { y, h } = lineOf(tables.copy, i + 1);
        return (
          <g key={i}>
            {follow && (
              <rect className="chip" {...rect({ ...between, y, h })} />
            )}
            <text
              className={follow ? "name" : "place"}
              x={between.x + between.w / 2}
              y={y + 12}
              textAnchor="middle"
            >
              {follow && copy !== right ? "≠" : "="}
            </text>
          </g>
        );
      })}
      <Stock
        box={tables.live}
        name="products"
        value={live}
        hot={live !== wrong}
      />

      <Spot box={focus && boxOf(l, focus)} />
      {trips.map(({ key, points, at, text }) => (
        <Packet
          key={key}
          {...{ points, at, text }}
          w={text.length > 6 ? 94 : 56}
        />
      ))}
    </>
  );
}

/** A job that compares two tables, and repairs the one row that differs. */
export function Repair() {
  const { repeat, turn, ...live } = useJob();
  const { busy, adds, twice } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A Trino query compares two tables in a data lake, the trusted stock of five products and a copy of MySQL’s table. The repair of the one row that differs goes through Kafka and Flink to MySQL, and Debezium copies that row back to the lake"
      live={live}
      layouts={{ wide, narrow }}
      rows={7}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy && twice} onClick={repeat}>
        Deliver the repair twice
      </Button>
      <Switch
        label="Add 18 instead of setting 31"
        on={adds}
        onChange={(on) => turn(on)}
      />
    </Stage>
  );
}
