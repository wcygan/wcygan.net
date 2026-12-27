import { Button, Switch } from "~/pieces";
import { Check } from "~/pieces/screen";
import {
  bendOf,
  close,
  Count,
  lineOf,
  rect,
  Row,
  Spots,
  Stage,
  Table,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
  type Toward,
} from "~/pieces/server";
import {
  Connector,
  effectsOf,
  inside,
  Flows,
  mover,
  System,
  type Going,
} from "~/pieces/systems";

/** The stock of five products, as it should be. It is only an example. */
const trusted = [12, 7, 31, 4, 18];
/** The one that is wrong, and how much is missing. */
const product = 3;
const [right, wrong] = [31, 13];
const missing = right - wrong;

/** Where an event can go. Each way is named after its end. */
type Way = "kafka" | "flink" | "stock" | "debezium" | "copy";
type Place = "sql" | "tables" | "differs" | "kafka" | "stock" | "copy";
interface State extends Live<Place> {
  /** How many products Trino has compared. */
  compared: number;
  /** What Kafka has. */
  repair: string | null;
  /** The stock of product 3 in MySQL, in the lake’s copy, and before its last change. */
  live: number;
  copy: number;
  before: number;
  /** How many rows the last repair has changed in MySQL. */
  changed: number | null;
  /** The program that has an event now. */
  holds: "flink" | "debezium" | null;
  /** Whether a run has found no difference. */
  equal: boolean;
  /** The repair adds what is missing. Otherwise it sets the right number. */
  adds: boolean;
  /** Whether Kafka delivers the repair twice. */
  twice: boolean;
  events: readonly Going<Way>[];
}

const start = "trino:shop> ";
const more = "         -> ";
const query = [
  "SELECT * FROM trusted",
  "EXCEPT SELECT * FROM products;",
] as const;
const typed = [start + query[0], more + query[1]];
/** What Trino prints: the rows that should be in MySQL, and aren’t. */
const head = [" id | stock ", "----+-------"];
const answer = [...head, `  ${product} |    ${right} `, "(1 row)", start];
const nothing = [...head, "(0 rows)", start];

const fresh: State = {
  lines: [start],
  flights: [],
  events: [],
  busy: false,
  focus: null,
  says: "Every hour, a job compares the stock with data you trust.",
  compared: 0,
  repair: null,
  live: wrong,
  copy: wrong,
  before: wrong,
  changed: null,
  holds: null,
  equal: false,
  adds: false,
  twice: false,
};
/** What there is to see before anything moves. */
const found: State = {
  ...fresh,
  lines: [...typed, ...answer],
  compared: trusted.length,
  repair: `stock = ${right}`,
  live: right,
  changed: 1,
  focus: "differs",
  says: "Only product 3 differs, so the job sends one repair to MySQL.",
};

/** Milliseconds along each way. */
const along: Readonly<Record<Way, number>> = {
  kafka: 1100,
  flink: 750,
  stock: 700,
  debezium: 1000,
  copy: 1100,
};

function useJob() {
  const { state, now, set, run, stop } = useServer<Place, State>(found);
  const step = mover<Place, Way, State>(set, along);

  const deliver = (tools: Tools<Place>, says: string) => {
    const { adds, live } = now.current;
    const after = adds ? live + missing : right;
    return step(
      tools,
      says,
      ["kafka", "stock"],
      { to: "flink", there: { holds: "flink", focus: null } },
      {
        to: "stock",
        wait: along.flink + inside,
        there: {
          holds: null,
          before: live,
          live: after,
          changed: after === live ? 0 : 1,
        },
      },
    );
  };

  /** One run of the job, and the next one, after the copy in the lake has changed. */
  const work = (how: Partial<Pick<State, "adds" | "twice">>) =>
    run(async (tools) => {
      const { type, print, over, look } = tools;
      const { adds, twice } = { ...now.current, ...how };
      set({ ...fresh, adds, twice, busy: true });
      const compare = (ms: number) =>
        over(ms, (at) => set({ compared: Math.floor(at * trusted.length) }));

      // Whoever wants to know more has already seen the query being typed.
      if (twice) set({ lines: typed });
      await look("sql", fresh.says, twice ? 1600 : 900);
      if (!twice) {
        await type(query[0], start);
        print(more);
        await type(query[1], more);
      }
      await look("tables", "Trino compares every product.", 300);
      await compare(1500);
      print(...answer);
      await look(
        "differs",
        `Only product 3 differs. It should be ${right}, not ${wrong}.`,
        2300,
      );

      await step(
        tools,
        adds
          ? `This repair adds ${missing} to the stock.`
          : `So the job sends one repair, to set the stock to ${right}.`,
        ["sql", "kafka"],
        {
          to: "kafka",
          there: {
            repair: adds ? `stock + ${missing}` : `stock = ${right}`,
          },
        },
      );
      await deliver(tools, "Flink reads it from Kafka, and changes the row.");
      await look("stock", `MySQL has ${right} now, which is right.`, 1700);
      if (twice) {
        await deliver(tools, "But Kafka can deliver the same repair twice.");
        await look(
          "stock",
          adds
            ? `Now ${missing} was added twice, and ${now.current.live} is wrong.`
            : `It was ${right} already, so MySQL changes nothing.`,
          2400,
        );
      }

      const { live, copy } = now.current;
      await step(
        tools,
        "Debezium copies the new row to the lake.",
        ["stock", "copy"],
        { to: "debezium", there: { holds: "debezium", focus: null } },
        {
          to: "copy",
          wait: along.debezium + inside,
          there: { holds: null, before: copy, copy: live },
        },
      );

      set({ lines: typed, compared: 0 });
      await look("tables", "The next run compares them again.", 900);
      await compare(1000);
      const equal = live === right;
      print(...(equal ? nothing : answer));
      set({ equal });
      // It also says what the second delivery did, to someone who didn’t see it.
      const twoTimes = adds
        ? `Adding ${missing} twice made it ${live}`
        : `Setting it to ${right} twice is still ${right}`;
      await look(
        equal ? "tables" : "differs",
        !twice
          ? "The next run finds no difference."
          : equal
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
  kafka: Box;
  topic: Box;
  flink: Box;
  mysql: Box;
  debezium: Box;
  /** The side where events leave Debezium. */
  toward: Toward;
  /** What Trino reads. The session is above the drawing. */
  reads: readonly Point[];
  ways: Record<Way, readonly Point[]>;
}
const wide: Layout = {
  width: 644,
  height: 237,
  lake: { x: 1, y: 14, w: 236, h: 222 },
  tables: {
    trusted: { x: 10, y: 64, w: 92, h: 160 },
    copy: { x: 136, y: 64, w: 92, h: 160 },
    live: { x: 517, y: 64, w: 117, h: 160 },
  },
  kafka: { x: 262, y: 18, w: 142, h: 92 },
  topic: { x: 270, y: 48, w: 116, h: 55 },
  flink: { x: 434, y: 43, w: 44, h: 42 },
  mysql: { x: 508, y: 8, w: 135, h: 228 },
  debezium: { x: 350, y: 141, w: 44, h: 42 },
  toward: "left",
  reads: [
    [119, 20],
    [119, -12],
  ],
  // Debezium is as high as the row that it copies.
  ways: {
    kafka: [
      [333, -12],
      [333, 18],
    ],
    flink: [
      [397, 64],
      [434, 64],
    ],
    stock: [
      [478, 64],
      [508, 64],
    ],
    debezium: [
      [508, 162],
      [394, 162],
    ],
    copy: [
      [350, 162],
      [237, 162],
    ],
  },
};
const narrow: Layout = {
  width: 342,
  height: 340,
  lake: { x: 24, y: 8, w: 184, h: 210 },
  tables: {
    trusted: { x: 32, y: 48, w: 74, h: 160 },
    copy: { x: 126, y: 48, w: 74, h: 160 },
    live: { x: 240, y: 163, w: 93, h: 160 },
  },
  kafka: { x: 34, y: 230, w: 126, h: 94 },
  topic: { x: 42, y: 260, w: 102, h: 55 },
  flink: { x: 176, y: 257, w: 40, h: 40 },
  mysql: { x: 232, y: 107, w: 109, h: 228 },
  debezium: { x: 264, y: 41, w: 44, h: 42 },
  toward: "up",
  reads: [
    [116, 14],
    [116, -12],
  ],
  ways: {
    kafka: bendOf([
      [10, -12],
      [10, 277],
      [34, 277],
    ]),
    flink: [
      [153, 277],
      [176, 277],
    ],
    stock: [
      [216, 277],
      [232, 277],
    ],
    debezium: [
      [286, 107],
      [286, 83],
    ],
    copy: [
      [264, 62],
      [208, 62],
    ],
  },
};

/** Where the repair is, low enough for a red box between it and the name. */
const entryIn = ({ y, ...topic }: Box): Box => ({ ...topic, y: y + 5 });
/** What the red box goes around. */
function boxesOf({ tables, topic }: Layout) {
  const { trusted, copy, live } = tables;
  const [first, last] = [trusted, copy].map((table) => lineOf(table, product));
  return {
    tables: close({ ...trusted, w: copy.x + copy.w - trusted.x }),
    differs: close({ ...first!, w: last!.x + last!.w - first!.x }),
    kafka: close(lineOf(entryIn(topic), 0)),
    stock: close(lineOf(live, product)),
    copy: close(last!),
  };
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
  before = value,
  written = 1,
  hot,
  compared = 0,
}: {
  box: Box;
  name: string;
  /** The stock of product 3, which is the only one that changes. */
  value: number;
  /** The one that `value` takes the place of, and how much of `value` is there. */
  before?: number;
  written?: number;
  hot: boolean;
  /** How many rows are done with, because they are equal. */
  compared?: number;
}) {
  const row = { box, small: true, roomy: true };
  return (
    <>
      <Table box={box} name={name} />
      <Row {...row} line={0} text={columns(box, "id", "stock")} dim />
      {trusted.map((stock, i) => {
        const id = i + 1;
        const follow = id === product;
        return (
          <Row
            key={id}
            {...row}
            line={id}
            text={columns(box, id, follow ? value : stock)}
            before={columns(box, id, before)}
            written={follow ? written : 1}
            hot={follow && hot}
            dim={!follow && id <= compared}
          />
        );
      })}
    </>
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { compared, repair, live, copy, before, changed, equal } = state;
  const { holds, events, focus } = state;
  const { on, written, entering, leaving, through } = effectsOf(events);
  const { tables, topic, flink } = l;
  const lineTo = (way: Way) => ({ points: l.ways[way], events: on(way) });
  // From the edge of one row to the edge of the other.
  const edge = tables.trusted.x + tables.trusted.w - 3;
  const between = { x: edge, w: tables.copy.x + 3 - edge };
  return (
    <>
      <Flows
        lines={[
          { points: l.reads },
          ...(["kafka", "stock", "debezium", "copy"] as const).map(lineTo),
        ]}
      />
      <System
        kind="lake"
        name="Data lake"
        box={l.lake}
        lit={entering("copy")}
      />
      <System kind="queue" name="Kafka" box={l.kafka} lit={leaving("flink")} />
      <System kind="database" name="MySQL" box={l.mysql} />
      <Flows lines={[lineTo("flink")]} />
      <Connector
        name="Flink"
        work="gear"
        box={flink}
        full={holds === "flink" ? through("flink", "stock") : undefined}
      />
      <Connector
        name="Debezium"
        box={l.debezium}
        toward={l.toward}
        full={holds === "debezium" ? through("debezium", "copy") : undefined}
      />
      {changed !== null && (
        <Count
          x={flink.x + flink.w / 2}
          y={flink.y + flink.h + 20}
          name="Changed"
          total={String(changed)}
        />
      )}
      {equal && <Check x={l.lake.x + l.lake.w - 21} y={l.lake.y + 25.5} />}

      <Table box={topic} name="Topic repairs" />
      {repair && (
        <Row
          box={entryIn(topic)}
          line={0}
          text={`${product} ${repair}`}
          written={written("kafka")}
          hot
          small
          roomy
        />
      )}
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
        before={before}
        written={written("copy")}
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
        before={before}
        written={changed ? written("stock") : 1}
        hot={live !== wrong}
      />
      <Spots focus={focus} boxes={boxesOf(l)} />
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
