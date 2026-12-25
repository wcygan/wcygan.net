import { Button, Choice } from "~/pieces";
import {
  centerOf,
  Chip,
  Drive,
  Ground,
  Memory,
  middle,
  Packet,
  pathOf,
  placeOn,
  Port,
  Processor,
  rect,
  Spot,
  Stage,
  Tile,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/* ---- Nine servers in three regions ---- */

const regions = ["A", "B", "C"] as const;
type Region = (typeof regions)[number];
/** The primary of a region is 0. Its two replicas are 1 and 2. */
type Machine = `${Region}${0 | 1 | 2}`;
const primary = (region: Region): Machine => `${region}0`;
const replicas = (region: Region): Machine[] => [`${region}1`, `${region}2`];
const machines = regions.flatMap((r) => [primary(r), ...replicas(r)]);

/** One server, or several with commas between them, or the app that writes. */
type Spread = string;
interface Copies extends Live<Spread> {
  /** The region that took the last write. */
  home: Region;
  /** The row that it wrote. */
  row: number;
  /** The servers that have it. */
  has: readonly Machine[];
}
const everyone: Copies = {
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  home: "A",
  row: 42,
  has: machines,
  says: "All nine servers have the row. The next write can go to any region.",
};

function useRegions() {
  const { state, now, set, run, stop } = useServer<Spread, Copies>(everyone);

  const write = (home: Region) =>
    run(async ({ look, send, pause }) => {
      // Until someone has the row, it is still to be written.
      const row = now.current.row + Number(now.current.has.length > 0);
      const others = regions.filter((region) => region !== home);
      /** Copies the row to all of these. No two of them start together. */
      const copy = async (
        says: string,
        ways: readonly (readonly [from: Machine, to: Machine])[],
      ) => {
        await look(ways.map(([, to]) => to).join(), says, 500);
        const trips = ways.map(async ([from, to], i) => {
          await pause(ways[i - 1]?.[0] === from ? 650 : 0);
          await send(from, to, `${row}`, { ms: 2200, focus: null });
          set({ has: [...now.current.has, to] });
        });
        await Promise.all(trips);
        await pause(700);
      };
      set({ home, row, has: [], flights: [] });
      const first = primary(home);
      await look(first, `An app writes row ${row} in region ${home}.`, 1000);
      await send("app", first, `${row}`, { ms: 1500 });
      set({ has: [first] });
      await pause(700);
      await copy(
        "The two replicas in that region copy it.",
        replicas(home).map((to) => [first, to]),
      );
      await copy(
        "Pipelines bring it to the primaries of the other regions.",
        others.map((r) => [first, primary(r)]),
      );
      await copy(
        "Their replicas copy it as well.",
        others.flatMap((r) =>
          replicas(r).map((to) => [primary(r), to] as const),
        ),
      );
      set({ focus: null, says: everyone.says });
    });

  const again = () => {
    stop();
    set({ ...everyone, has: [], says: "Each region has three servers." });
  };
  return { state, write, again, play: () => void write("A"), stop };
}

interface Racks {
  width: number;
  height: number;
  /** One region, and the space from one to the next. */
  rack: Box;
  step: number;
  /** Its first server, seen from the rack, and the space to the next. */
  unit: Box;
  down: number;
  /** The row that a server has, seen from the server. */
  tile: Box;
  port: Box;
  role: Point;
  /** Where the cables of a rack run, seen from the rack. */
  lane: number;
  /** Where the app's row comes in, seen from the rack. */
  entry: number;
}
const wideRacks: Racks = {
  width: 644,
  height: 226,
  rack: { x: 0, y: 30, w: 202, h: 196 },
  step: 221,
  unit: { x: 8, y: 38, w: 172, h: 44 },
  down: 50,
  tile: { x: 92, y: 11, w: 52, h: 22 },
  port: { x: 152, y: 16, w: 14, h: 12 },
  role: [34, 27],
  lane: 191,
  entry: 126,
};
const narrowRacks: Racks = {
  width: 342,
  height: 262,
  rack: { x: 0, y: 30, w: 108, h: 232 },
  step: 117,
  unit: { x: 5, y: 36, w: 83, h: 58 },
  down: 64,
  tile: { x: 11, y: 28, w: 48, h: 22 },
  port: { x: 66, y: 33, w: 12, h: 12 },
  role: [26, 20],
  lane: 95,
  entry: 81,
};
const trunk = 12;
const inside = (outer: Box, box: Box): Box => ({
  ...box,
  x: outer.x + box.x,
  y: outer.y + box.y,
});
const rackOf = (l: Racks, region: Region): Box => ({
  ...l.rack,
  x: regions.indexOf(region) * l.step,
});
function unitOf(l: Racks, machine: Machine): Box {
  const [region, n] = [machine[0] as Region, Number(machine[1])];
  const { y, ...unit } = l.unit;
  return inside(rackOf(l, region), { ...unit, y: y + n * l.down });
}
/** Where the cable of a server leaves it, and where it meets the others. */
function cableOf(l: Racks, machine: Machine): [Point, Point] {
  const [x, y] = centerOf(inside(unitOf(l, machine), l.port));
  return [
    [x, y],
    [rackOf(l, machine[0] as Region).x + l.lane, y],
  ];
}
function spreadOf(l: Racks, from: Spread, to: Machine): Point[] {
  if (from === "app") {
    const x = rackOf(l, to[0] as Region).x + l.entry;
    const [tile, y] = centerOf(inside(unitOf(l, to), l.tile));
    return [
      [x, 0],
      [x, y],
      [tile, y],
    ];
  }
  const [start, turn] = cableOf(l, from as Machine);
  const [end, back] = cableOf(l, to);
  const across: Point[] =
    from[0] === to[0]
      ? []
      : [
          [turn[0], trunk],
          [back[0], trunk],
        ];
  return [start, turn, ...across, back, end];
}

function Nine({ l, state }: { l: Racks; state: Copies }) {
  const { flights, focus, row, has } = state;
  const trips = flights.map(({ from, to, ...rest }) => ({
    ...rest,
    key: `${from} ${to}`,
    points: spreadOf(l, from, to as Machine),
  }));
  const talks = (machine: Machine) =>
    flights.some(({ from, to }) => from === machine || to === machine);
  const units = (focus?.split(",") ?? []).map((m) => unitOf(l, m as Machine));
  const [left, top] = [
    Math.min(...units.map(({ x }) => x)),
    Math.min(...units.map(({ y }) => y)),
  ];
  const spot = units.length && {
    x: left,
    y: top,
    w: Math.max(...units.map(({ x, w }) => x + w)) - left,
    h: Math.max(...units.map(({ y, h }) => y + h)) - top,
  };
  return (
    <>
      {regions.map((region) => (
        <g key={region}>
          <rect className="rack" {...rect(rackOf(l, region))} rx={12} />
          <text
            className="title"
            x={rackOf(l, region).x + 14}
            y={l.rack.y + 25}
          >
            Region {region}
          </text>
        </g>
      ))}
      {["B0", "C0", ...regions.flatMap(replicas)].map((to) => (
        <path
          key={to}
          className="patch"
          d={pathOf(
            spreadOf(
              l,
              to[1] === "0" ? "A0" : primary(to[0] as Region),
              to as Machine,
            ),
          )}
        />
      ))}
      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      {machines.map((machine) => {
        const unit = unitOf(l, machine);
        const [x, y] = [unit.x + l.role[0], unit.y + l.role[1]];
        return (
          <g key={machine}>
            <rect className="unit" {...rect(unit)} rx={3} />
            <rect className="ear" {...rect({ ...unit, w: 6 })} rx={3} />
            <circle
              className="led"
              data-on={!talks(machine) || undefined}
              data-busy={talks(machine) || undefined}
              cx={x - 11}
              cy={y - 4.5}
              r={3.5}
            />
            <text
              className="role"
              data-leads={machine[1] === "0" || undefined}
              {...{ x, y }}
            >
              {machine[1] === "0" ? "primary" : "replica"}
            </text>
            <Tile box={inside(unit, l.tile)} read={has.includes(machine)}>
              {`row ${has.includes(machine) ? row : row - 1}`}
            </Tile>
            <Port box={inside(unit, l.port)} />
          </g>
        );
      })}
      <Spot box={spot || null} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} w={26} />
      ))}
    </>
  );
}

/** One write, on its way to all the servers. */
export function Regions() {
  const { write, ...live } = useRegions();
  return (
    <Stage<Spread, Copies, Racks>
      label="Three regions, each with one primary and two replicas. A row that is written in one region is copied to all nine servers."
      live={live}
      layouts={{ wide: wideRacks, narrow: narrowRacks }}
      draw={(l) => <Nine l={l} state={live.state} />}
    >
      <Choice
        label="Write a row in region"
        value={live.state.home}
        options={regions}
        onChange={(region) => void write(region)}
      />
    </Stage>
  );
}

/* ---- One server, to scale ---- */

/** The whole dataset, 14.8 TiB, in squares as large as the cache, 100 GiB. */
const squares = Math.round((14.8 * 1024) / 100);
const asked = 1000;
/** How many reads it takes for a page to arrive. */
const travels = 100;
/** The squares that a page comes from, and when. They are anywhere. */
const misses = [111, 40, 137, 2, 80, 147, 29, 76, 125, 69, 151, 82, 74].map(
  (square, i) => ({ at: 30 + i * 66, square }),
);

interface Reads extends Live<"pool" | "drive"> {
  reads: number;
}
const small = "98.7% of reads come from a cache smaller than 1% of the data.";
const read: Reads = {
  lines: [],
  flights: [],
  busy: false,
  focus: "pool",
  reads: asked,
  says: small,
};

function useReads() {
  const { state, set, run, stop } = useServer<"pool" | "drive", Reads>(read);

  const ask = (first: boolean) =>
    run(async ({ look, over }) => {
      set({ reads: 0 });
      if (first) {
        const all = `The data on the drive fills ${squares} squares of 100 GiB.`;
        await look("drive", all, 2600);
        await look("pool", "The cache in memory is one square.", 2400);
      }
      const middle = 0.45;
      set({ focus: null, says: "Queries read 1,000 pages of the data." });
      const go = (from: number, to: number) =>
        over((to - from) * 10_000, (at) =>
          set({ reads: asked * (from + (to - from) * at) }),
        );
      await go(0, middle);
      set({ says: "Nearly all of them are in that one square." });
      await go(middle, 1);
      await look("drive", "Only 13 of 1,000 came from the drive.", 2600);
      await look("pool", small, 0);
    });

  const again = () => {
    stop();
    const says = "This is one of the servers. Each square is 100 GiB.";
    set({ ...read, reads: 0, focus: null, says });
  };
  return { state, ask, again, play: () => void ask(true), stop };
}

interface Scale {
  width: number;
  height: number;
  ram: Box;
  pool: Box;
  cpu: Box;
  ssd: Box;
  data: Box;
  controller?: Box;
  /** The first square of a chip, seen from the chip, and the space to the next. */
  first: Point;
  size: number;
  step: number;
  across: number;
}
const wideScale: Scale = {
  width: 644,
  height: 400,
  ram: { x: 16, y: 16, w: 450, h: 94 },
  pool: { x: 40, y: 27, w: 402, h: 58 },
  cpu: { x: 512, y: 32, w: 100, h: 50 },
  ssd: { x: 16, y: 140, w: 604, h: 246 },
  data: { x: 40, y: 151, w: 473, h: 224 },
  controller: { x: 524, y: 236, w: 82, h: 54 },
  first: [10, 28],
  size: 20,
  step: 24,
  across: 19,
};
const narrowScale: Scale = {
  width: 342,
  height: 366,
  ram: { x: 8, y: 10, w: 244, h: 86 },
  pool: { x: 25, y: 19, w: 210, h: 52 },
  cpu: { x: 276, y: 26, w: 54, h: 42 },
  ssd: { x: 8, y: 126, w: 320, h: 230 },
  data: { x: 25, y: 135, w: 288, h: 212 },
  first: [9, 28],
  size: 14,
  step: 17,
  across: 16,
};
const squareOf = (l: Scale, chip: Box, i: number): Box => ({
  x: chip.x + l.first[0] + (i % l.across) * l.step,
  y: chip.y + l.first[1] + Math.floor(i / l.across) * l.step,
  w: l.size,
  h: l.size,
});
/** From a square on the drive to the processor. */
function wayUp(l: Scale, square: number): Point[] {
  const start = centerOf(squareOf(l, l.data, square));
  const cpu = centerOf(l.cpu);
  if (l.controller) {
    const [x, y] = centerOf(l.controller);
    return [start, [l.data.x + l.data.w + 5, start[1]], [x, y], cpu];
  }
  const lane = (l.ram.y + l.ram.h + l.ssd.y) / 2;
  return [start, [start[0], lane], [cpu[0], lane], cpu];
}

function ToScale({ l, state: { reads, focus } }: { l: Scale; state: Reads }) {
  const pool = squareOf(l, l.pool, 0);
  const cpu = centerOf(l.cpu);
  const [x, y] = centerOf(pool);
  const across: Point[] = [
    [x, y],
    [l.cpu.x, y],
  ];
  /** How far each page is that is on its way now. */
  const flying = (from: number) => {
    const at = (reads - from) / travels;
    return at > 0 && at < 1 ? at : null;
  };
  const hits = Array.from({ length: 90 }, (_, i) => flying(i * 10));
  const slow = misses.filter(({ at }) => reads > at);
  const tally = (chip: Box, n: number) => {
    const right = chip.x + chip.w - 20;
    return (
      <>
        <text className="tally" x={right - 41} y={chip.y + 21} textAnchor="end">
          {n}
        </text>
        <text className="aside" x={right} y={chip.y + 21} textAnchor="end">
          reads
        </text>
      </>
    );
  };
  return (
    <>
      <Ground box={{ x: 0, y: 0, w: l.width, h: l.height }} />
      {[-6, 0, 6].map((off) => (
        <g key={off}>
          <path className="trace" d={`M${l.pool.x} ${y + off}H${l.cpu.x}`} />
          <path
            className="trace"
            d={`M${cpu[0] + off} ${cpu[1]}V${l.controller?.y ?? l.ssd.y}`}
          />
        </g>
      ))}
      <Memory box={l.ram} />
      <Chip box={l.pool} name="Cache, 100 GiB" />
      {tally(l.pool, Math.round((reads / asked) * (asked - misses.length)))}
      <Tile box={pool} read />
      {!hits.some((at) => at !== null) && (
        <text className="aside" x={pool.x + pool.w + 9} y={y + 4.5}>
          Recent rows, index pages
        </text>
      )}
      <Drive box={l.ssd} />
      <Chip box={l.data} name="Data, 14.8 TiB" />
      {tally(l.data, slow.filter(({ at }) => reads >= at + travels).length)}
      {Array.from({ length: squares }, (_, i) => (
        <Tile
          key={i}
          box={squareOf(l, l.data, i)}
          read={slow.some(({ square }) => square === i)}
          plain
        />
      ))}
      {l.controller && (
        <>
          <rect className="lid" {...rect(l.controller)} rx={3} />
          <text
            className="etched"
            x={middle(l.controller)}
            y={l.controller.y + l.controller.h / 2 + 4}
          >
            controller
          </text>
        </>
      )}
      {hits.map((at, i) => {
        if (at === null) return null;
        const [cx, cy] = placeOn(across, at);
        return <circle key={i} className="grain" {...{ cx, cy }} r={5} />;
      })}
      {slow.map(({ at: from, square }) => {
        const at = flying(from);
        if (at === null) return null;
        const [cx, cy] = placeOn(wayUp(l, square), at);
        return <circle key={from} className="grain" {...{ cx, cy }} r={6} />;
      })}
      <Processor box={l.cpu} name="mysqld" />
      <Spot box={focus && { pool: l.pool, drive: l.data }[focus]} />
    </>
  );
}

/** What the cache answers, and what the drive answers. */
export function HitRate() {
  const { ask, ...live } = useReads();
  return (
    <Stage<"pool" | "drive", Reads, Scale>
      label={`One server. Its cache is one square of 100 GiB, and its data is ${squares} of them. Of 1,000 page reads, 987 are answered by the cache and 13 by the drive.`}
      live={live}
      layouts={{ wide: wideScale, narrow: narrowScale }}
      draw={(l) => <ToScale l={l} state={live.state} />}
    >
      <Button working={live.state.busy} onClick={() => void ask(false)}>
        Read 1,000 pages
      </Button>
    </Stage>
  );
}

/* ---- One lookup ---- */

type Age = "This week" | "Last year";
const ages: readonly Age[] = ["This week", "Last year"];
const levels = ["1 page", "1,000 pages", "1 million pages", "1 billion pages"];
/** The rows are in the order of their IDs, so the new ones are at the end. */
const wanted: Record<Age, number> = { "This week": 7, "Last year": 2 };
/** The pages of rows that are in memory, because someone reads them often. */
const kept = [6, 7];

type Step = `level ${number}`;
interface Found extends Live<Step> {
  age: Age;
  /** How many pages it has read. */
  read: number;
}
const found: Found = {
  lines: [],
  flights: [],
  busy: false,
  focus: "level 3",
  age: "Last year",
  read: 4,
  says: "Three pages from memory and one from the drive: about ten times as long.",
};

function useLookup() {
  const { state, set, run, later, stop } = useServer<Step, Found>(found);

  const look = (age: Age) =>
    run(async (tools) => {
      const step = (level: number, says: string, ms: number) => {
        set({ read: level + 1 });
        return tools.look(`level ${level}`, says, ms);
      };
      set({ age, read: 0, focus: null });
      const from = age === "This week" ? "of this week" : "of last year";
      await step(
        0,
        `A query wants one row ${from}. It starts at the top.`,
        2400,
      );
      await step(1, "That page says which of 1,000 pages is next.", 2200);
      await step(2, "The next one says which of a million.", 2200);
      if (kept.includes(wanted[age]))
        await step(3, "Even the row is in memory, because it is new.", 2400);
      else await step(3, "The row is old, so its page is on the drive.", 2400);
      set({
        says:
          age === "This week"
            ? "It read four pages of a billion, and none from the drive."
            : found.says,
      });
    });

  const again = () => {
    stop();
    const says = "This is the index of a table with billions of rows.";
    set({ ...found, age: "This week", read: 0, focus: null, says });
  };
  const play = async () => {
    await look("This week");
    later(2200, () => void look("Last year"));
  };
  return { state, look, again, play: () => void play(), stop };
}

interface Tree {
  width: number;
  height: number;
  ram: Box;
  top: Box;
  ssd: Box;
  rows: Box;
  /** The size of a page, and the space from one page of rows to the next. */
  page: Pick<Box, "w" | "h">;
  first: number;
  step: number;
  /** The top of each level, and of the pages of rows that are in memory. */
  tops: readonly number[];
  copies: number;
  /** Where the names of the levels end. */
  names: number;
}
const wideTree: Tree = {
  width: 644,
  height: 330,
  ram: { x: 16, y: 14, w: 612, h: 218 },
  top: { x: 40, y: 24, w: 564, h: 182 },
  ssd: { x: 16, y: 250, w: 604, h: 66 },
  rows: { x: 40, y: 260, w: 556, h: 46 },
  page: { w: 36, h: 24 },
  first: 58,
  step: 54,
  tops: [36, 80, 124, 271],
  copies: 170,
  names: 584,
};
const narrowTree: Tree = {
  width: 342,
  height: 330,
  ram: { x: 8, y: 10, w: 326, h: 222 },
  top: { x: 22, y: 20, w: 298, h: 186 },
  ssd: { x: 8, y: 250, w: 320, h: 66 },
  rows: { x: 25, y: 260, w: 288, h: 46 },
  page: { w: 18, h: 22 },
  first: 33,
  step: 22,
  tops: [34, 78, 122, 272],
  copies: 170,
  names: 304,
};
/** One page of a level. Each lies above the middle of what it points to. */
function pageOf(l: Tree, level: number, i: number, y = l.tops[level]!): Box {
  const under = 2 ** (3 - level);
  const x = l.first + (i * under + (under - 1) / 2) * l.step;
  return { x, y, ...l.page };
}
/** A page of rows, from memory if it is there. */
const rowsOf = (l: Tree, i: number) =>
  pageOf(l, 3, i, kept.includes(i) ? l.copies : l.tops[3]);

function Depth4({ l, state }: { l: Tree; state: Found }) {
  const { age, read, focus } = state;
  const goal = wanted[age];
  /** The page that this lookup reads on a level. */
  const stepOn = (level: number) => goal >> (3 - level);
  const boxOf = (level: number) =>
    level < 3 ? pageOf(l, level, stepOn(level)) : rowsOf(l, goal);
  const branches = [1, 2, 3].flatMap((level) =>
    Array.from({ length: 2 ** level }, (_, i) => {
      const from = pageOf(l, level - 1, i >> 1);
      const to = level < 3 ? pageOf(l, level, i) : rowsOf(l, i);
      const turn = from.y + from.h + 10;
      return {
        key: `${level} ${i}`,
        hot: read > level && stepOn(level) === i,
        d: pathOf([
          [middle(from), from.y + from.h],
          [middle(from), turn],
          [middle(to), turn],
          [middle(to), to.y],
        ]),
      };
    }),
  );
  return (
    <>
      <Ground box={{ x: 0, y: 0, w: l.width, h: l.height }} />
      <Memory box={l.ram} />
      <Drive box={l.ssd} />
      <Chip box={l.top} name="Memory" />
      <Chip box={l.rows} />
      {branches
        .sort((a, b) => Number(a.hot) - Number(b.hot))
        .map(({ key, hot, d }) => (
          <path
            key={key}
            className="branch"
            data-hot={hot || undefined}
            d={d}
          />
        ))}
      {levels.map((name, level) => (
        <g key={name}>
          {Array.from({ length: 2 ** level }, (_, i) => (
            <Tile
              key={i}
              box={pageOf(l, level, i)}
              plain
              read={
                read > level &&
                stepOn(level) === i &&
                !(level === 3 && kept.includes(i))
              }
            />
          ))}
          <text
            className="aside"
            x={l.names}
            y={l.tops[level]! + l.page.h / 2 + 4.5}
            textAnchor="end"
          >
            {name}
          </text>
        </g>
      ))}
      {kept.map((i) => (
        <Tile key={i} box={rowsOf(l, i)} read={read > 3 && goal === i} plain />
      ))}
      <text
        className="aside"
        x={l.names}
        y={l.copies + l.page.h / 2 + 4.5}
        textAnchor="end"
      >
        new rows
      </text>
      <Spot box={focus && boxOf(Number(focus.at(-1)))} />
    </>
  );
}

/** The pages of an index, and the way one lookup takes through them. */
export function Depth() {
  const { look, ...live } = useLookup();
  return (
    <Stage<Step, Found, Tree>
      label="A lookup reads one page at the top of an index, one of a thousand, and one of a million, all in memory. The page with the row, one of a billion, is in memory if the row is new, and on the drive if it is old."
      live={live}
      layouts={{ wide: wideTree, narrow: narrowTree }}
      draw={(l) => <Depth4 l={l} state={live.state} />}
    >
      <Choice
        label="Look up a row from"
        value={live.state.age}
        options={ages}
        onChange={(age) => void look(age)}
      />
    </Stage>
  );
}
