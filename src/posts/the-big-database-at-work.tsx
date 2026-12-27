import { Button, Choice } from "~/pieces";
import { memo } from "react";
import {
  requests,
  duration,
  lastMiss,
  fromDisk,
  readCounts,
  type Route,
} from "./page-reads";
import { Check, Screen } from "~/pieces/screen";
import {
  bendOf,
  Chip,
  close,
  Drive,
  fallOf,
  Ground,
  Memory,
  middle,
  Part,
  pathOf,
  Processor,
  Spots,
  Stage,
  Tile,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";
import {
  Connector,
  ending,
  eventAt,
  effectsOf,
  Flows,
  mover,
  System,
  type Going,
  type Line,
} from "~/pieces/systems";

/* ---- Nine servers in three regions ---- */

const regions = ["A", "B", "C"] as const;
type Region = (typeof regions)[number];
/** The primary of a region is 0. Its two replicas are 1 and 2. */
type Machine = `${Region}${0 | 1 | 2}`;
const primary = (region: Region): Machine => `${region}0`;
const replicas = (region: Region): Machine[] => [`${region}1`, `${region}2`];
const machines = regions.flatMap((r) => [primary(r), ...replicas(r)]);
const homeOf = (machine: Machine) => machine[0] as Region;
const leads = (machine: Machine) => machine === primary(homeOf(machine));

/** A primary, or both replicas of a region. Two of them have a space between them. */
type Spread = string;
interface Copies extends Live<Spread> {
  /** The region that took the last write. */
  home: Region;
  /** The row that it wrote. */
  row: number;
  /** The servers that have it. */
  has: readonly Machine[];
  /** A server gets each row once, so every way is named after its end. */
  events: readonly Going<Machine>[];
}
const everyone: Copies = {
  lines: [],
  flights: [],
  events: [],
  busy: false,
  focus: null,
  home: "A",
  row: 42,
  has: machines,
  says: "All nine servers have the row. The next write can go to any region.",
};
/** How many regions apart these are. */
const apart = (a: Region, b: Region) =>
  Math.abs(regions.indexOf(a) - regions.indexOf(b));
/** Milliseconds until a row is there, if it was written in this region. */
const timesFrom = (home: Region) =>
  Object.fromEntries(
    machines.map((machine) => [
      machine,
      leads(machine) ? 700 + 550 * apart(home, homeOf(machine)) : 850,
    ]),
  ) as Record<Machine, number>;

function useRegions() {
  const { state, now, set, run, stop } = useServer<Spread, Copies>(everyone);

  const write = (home: Region, first = false) =>
    run(async (tools) => {
      // Until someone has the row, it is still to be written.
      const row = now.current.row + Number(now.current.has.length > 0);
      /** The nearest one is first. */
      const others = regions
        .filter((region) => region !== home)
        .sort((a, b) => apart(home, a) - apart(home, b));
      const step = mover<Spread, Machine, Copies>(set, timesFrom(home));
      const copy = (
        says: string,
        places: readonly [from: Spread, to: Spread],
        to: readonly Machine[],
      ) => {
        const { has } = now.current;
        return step(
          tools,
          says,
          places,
          ...to.map((machine, i) => ({
            to: machine,
            // Two that go the same way don't start together.
            wait: leads(machine)
              ? 300 * Math.max(apart(home, homeOf(machine)) - 1, 0)
              : 0,
            there: { has: [...has, ...to.slice(0, i + 1)] },
          })),
        );
      };
      const all = (places: readonly Region[], what: 0 | "s") =>
        places.map((region) => `${region}${what}`).join(" ");

      if (first) await tools.pause(1600);
      set({ home, row, has: [], events: [] });
      await copy(
        `An app writes row ${row} in region ${home}.`,
        [`${home}0`, `${home}0`],
        [primary(home)],
      );
      await copy(
        "The two replicas in that region copy it.",
        [`${home}0`, `${home}s`],
        replicas(home),
      );
      await copy(
        "Pipelines bring it to the primaries of the other regions.",
        [`${home}0`, all(others, 0)],
        others.map(primary),
      );
      await copy(
        "Their replicas copy it as well.",
        [all(others, 0), all(others, "s")],
        others.flatMap(replicas),
      );
      set({ focus: null, says: everyone.says });
    });

  const again = () => {
    stop();
    const says = "Each region has one primary and two replicas.";
    set({ ...everyone, has: [], says });
  };
  return { state, write, again, play: () => void write("A", true), stop };
}

interface Map {
  width: number;
  height: number;
  /** One region, and the space from one to the next. */
  region: Box;
  step: number;
  /** Its servers, seen from the region: the primary, and the first replica. */
  primary: Box;
  replica: Box;
  /** From one replica to the other. */
  beside: number;
  /** Where the line of the app begins, seen from the region. */
  app: number;
  /** There is only room for the number of a row. */
  short: boolean;
}
const wideMap: Map = {
  width: 644,
  height: 252,
  region: { x: 0, y: 30, w: 202, h: 222 },
  step: 221,
  primary: { x: 55, y: 14, w: 92, h: 66 },
  replica: { x: 10, y: 122, w: 86, h: 66 },
  beside: 96,
  app: 12,
  short: false,
};
const narrowMap: Map = {
  width: 342,
  height: 252,
  region: { x: 0, y: 30, w: 108, h: 222 },
  step: 117,
  primary: { x: 28, y: 14, w: 52, h: 66 },
  replica: { x: 4, y: 122, w: 48, h: 66 },
  beside: 52,
  app: 1,
  short: true,
};
/** Where the pipelines run, above the regions. */
const trunk = 8;
const regionOf = (l: Map, region: Region): Box => ({
  ...l.region,
  x: regions.indexOf(region) * l.step,
});
function boxOf(l: Map, machine: Machine): Box {
  const { x, y } = regionOf(l, homeOf(machine));
  const box = leads(machine) ? l.primary : l.replica;
  return {
    ...box,
    x: x + box.x + (machine[1] === "2" ? l.beside : 0),
    y: y + box.y,
  };
}
/** The row of a server, below its name. */
const rowOf = ({ x, y, w }: Box): Box => ({
  x: x + 8,
  y: y + 36,
  w: w - 16,
  h: 19,
});
/** From an app, from the primary of another region, or from the one above. */
function wayOf(l: Map, from: Machine | "app", to: Machine): readonly Point[] {
  const end = boxOf(l, to);
  if (from === "app") {
    const y = end.y + 45.5;
    return [
      [regionOf(l, homeOf(to)).x + l.app, y],
      [end.x, y],
    ];
  }
  const start = boxOf(l, from);
  if (!leads(to))
    return fallOf([middle(start), start.y + start.h], [middle(end), end.y], 5);
  return bendOf(
    [
      [middle(start), start.y],
      [middle(start), trunk],
      [middle(end), trunk],
      [middle(end), end.y],
    ],
    18,
  );
}

function Nine({ l, state }: { l: Map; state: Copies }) {
  const { events, focus, home, row, has } = state;
  const { on, written } = effectsOf(events);
  /** Where a server gets the row from. */
  const sourceOf = (machine: Machine) =>
    !leads(machine)
      ? primary(homeOf(machine))
      : homeOf(machine) === home
        ? "app"
        : primary(home);
  const boxes = Object.fromEntries(
    regions.flatMap((region) => {
      const [first, second] = replicas(region).map((m) => boxOf(l, m));
      const both = { ...first!, w: second!.x + second!.w - first!.x };
      return [
        [primary(region), close(rowOf(boxOf(l, primary(region))))],
        [`${region}s`, both],
      ];
    }),
  );
  return (
    <>
      {regions.map((region) => {
        const box = regionOf(l, region);
        const y = box.y + box.h - 11;
        const [app] = wayOf(l, "app", primary(region));
        return (
          <g key={region}>
            <Ground box={box} />
            <text className="place" x={app![0]} y={app![1] - 9}>
              app
            </text>
            <text
              className="title"
              data-ink=""
              x={middle(box) - 11}
              y={y}
              textAnchor="middle"
            >
              Region {region}
            </text>
            {[primary(region), ...replicas(region)].every((machine) =>
              has.includes(machine),
            ) && <Check x={middle(box) + 33} y={y - 5} />}
          </g>
        );
      })}
      {/* Any region can take a write, so the pipelines have no direction. */}
      {(["AB", "BC", "AC"] as const).map(([from, to]) => (
        <path
          key={`${from}${to}`}
          className="wire"
          d={pathOf(wayOf(l, primary(from as Region), primary(to as Region)))}
        />
      ))}
      <Flows
        lines={[
          ...regions.flatMap((region) => [
            { points: wayOf(l, "app", primary(region)) },
            ...replicas(region).map((to) => ({
              points: wayOf(l, primary(region), to),
            })),
          ]),
          ...machines.map((machine) => ({
            points: wayOf(l, sourceOf(machine), machine),
            drawn: true,
            events: on(machine),
            trace: true,
            lit: has.includes(machine) ? 1 : 0,
          })),
        ]}
      />
      {machines.map((machine) => {
        const box = boxOf(l, machine);
        const there = has.includes(machine) ? written(machine) : 0;
        return (
          <g key={machine}>
            <System
              kind="database"
              small
              name={leads(machine) ? "primary" : "replica"}
              box={box}
            />
            {/* The new row is written over the last one. */}
            {[row - 1, row]
              .filter((n) => (n === row ? there > 0 : there < 1))
              .map((n) => (
                <Part key={n} to={n === row ? there : 1}>
                  <Tile box={rowOf(box)} read={n === row}>
                    {l.short ? `${n}` : `row ${n}`}
                  </Tile>
                </Part>
              ))}
          </g>
        );
      })}
      {[0, 1].map((i) => (
        <Spots key={i} focus={focus?.split(" ")[i] ?? null} boxes={boxes} />
      ))}
    </>
  );
}

/** One write, on its way to all the servers. */
export function Regions() {
  const { write, ...live } = useRegions();
  return (
    <Stage<Spread, Copies, Map>
      label="Three regions, each with one primary and two replicas. A row that is written in one region is copied to all nine servers."
      live={live}
      layouts={{ wide: wideMap, narrow: narrowMap }}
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

/* ---- How many reads need the drive ---- */

type Source = "query" | "hits" | "misses";
interface Reads extends Live<Source> {
  elapsed: number;
}
function atRead(elapsed: number) {
  function caption(focus: Source | null, says: string) {
    return { elapsed, focus, says };
  }
  if (elapsed >= duration)
    return caption(
      "hits",
      "The cache serves 987 of 1,000 reads (98.7%). Only 13 go to disk.",
    );
  if (elapsed >= lastMiss)
    return caption("misses", "Only 13 of the 1,000 page reads need the drive.");
  if (elapsed > 8350)
    return caption(
      null,
      "Each dot in motion groups several reads. Each mark below is one read.",
    );
  if (elapsed > 3680)
    return caption(
      null,
      "On a miss, InnoDB fetches the page from disk into the cache.",
    );
  if (elapsed > 1240)
    return caption(
      "hits",
      "If the page is in memory, MySQL can use it right away.",
    );
  return caption("query", "Incoming queries make MySQL look up pages.");
}
const read: Reads = {
  ...atRead(duration),
  lines: [],
  flights: [],
  busy: false,
};
function useReads() {
  const { state, set, run, stop } = useServer<Source, Reads>(read);
  const play = () =>
    void run(async ({ over }) => {
      set(atRead(0));
      await over(duration, (t) => set(atRead(t * duration)));
    });
  return {
    state,
    play,
    stop,
    again: () => {
      stop();
      set(atRead(0));
    },
  };
}

const wideScale = { width: 644, height: 522, inset: 52, columns: 100 };
const narrowScale = { width: 342, height: 582, inset: 0, columns: 50 };
type Scale = typeof narrowScale;

/** The same marks in two arrangements. Each one is a single page read.
 * A miss is a square, so the rare reads stand out without color, too. */
const ReadGrid = memo(function ReadGrid({
  l,
  checked,
  hits,
  disk,
}: {
  l: Scale;
  checked: number;
  hits: number;
  disk: number;
}) {
  const { width, columns } = l;
  const gap = 6;
  const left = (width - columns * gap) / 2 + 3;
  const rows = requests / columns;
  const y = 393;
  const marks = (isDisk: boolean, n: number) => {
    let path = "";
    for (let i = 0; i < checked && n > 0; i++) {
      if (fromDisk(i) !== isDisk) continue;
      path += `M${left + (i % columns) * gap} ${y + 47 + Math.floor(i / columns) * gap}h.01`;
      n--;
    }
    return path;
  };
  const done = hits + disk;
  return (
    <>
      <Screen
        box={{ x: 0, y, w: width, h: l.height - y }}
        title="Page reads"
        note={`${done.toLocaleString("en-US")} / 1,000`}
      />
      <path
        stroke="var(--pieces-missing-edge)"
        opacity={0.45}
        strokeDasharray="0.01 5.99"
        strokeWidth={3.6}
        strokeLinecap="round"
        d={Array.from(
          { length: rows },
          (_, i) => `M${left} ${y + 47 + i * gap}h${(columns - 1) * gap + 1}`,
        ).join("")}
      />
      <path
        data-hits={hits}
        stroke="var(--pieces-follow)"
        strokeWidth={3.8}
        strokeLinecap="round"
        d={marks(false, hits)}
      />
      <path
        data-misses={disk}
        stroke="var(--pieces-second)"
        strokeWidth={5.5}
        strokeLinecap="square"
        d={marks(true, disk)}
      />
      <circle
        cx={left + 4}
        cy={l.height - 17}
        r={4}
        fill="var(--pieces-follow)"
      />
      <text className="tick" data-hot x={left + 15} y={l.height - 13}>
        {hits} cache hits
      </text>
      <rect
        x={width - left - 125}
        y={l.height - 21}
        width={8}
        height={8}
        fill="var(--pieces-second)"
      />
      <text
        className="tick"
        data-second
        textAnchor="end"
        x={width - left}
        y={l.height - 13}
      >
        {disk} {disk === 1 ? "disk read" : "disk reads"}
      </text>
    </>
  );
});
/** Query and result share the top lane. Every lookup checks the buffer pool.
 * Only the misses take the blue detour. */
function Lookups({ l, state }: { l: Scale; state: Reads }) {
  const { width, inset } = l;
  const { elapsed, focus } = state;
  const { hits, disk, checked, events, arrived } = readCounts(elapsed);
  const app = { x: inset + 17, y: 28, w: 70, h: 42 };
  const cpu = { x: width - inset - 147, y: 23, w: 126, h: 50 };
  const ram = { x: inset + 9, y: 143, w: width - 2 * inset - 18, h: 89 };
  const pool = { x: ram.x + 17, y: ram.y + 10, w: ram.w - 34, h: 55 };
  const drive = { x: ram.x, y: 298, w: ram.w - 6, h: 74 };
  const file = { x: pool.x, y: drive.y + 10, w: pool.w, h: 54 };
  const a = app.x + app.w - 5;
  const b = cpu.x - 6;
  const x = cpu.x + 18;
  const back = cpu.x + 108;
  function lane(route: Route, from: Point, to: Point, second = false): Line {
    return {
      points: [from, to],
      second,
      bare: true,
      trace: true,
      lit: arrived(route) ? 1 : 0,
      events: events(route, ending).map((p) =>
        eventAt(elapsed - p.start, p.duration),
      ),
    };
  }
  const tally = (chip: Box, n: number, isDisk: boolean) => {
    const right = chip.x + chip.w - 22;
    return (
      <>
        <text className="aside" x={chip.x + 12} y={chip.y + 39}>
          {isDisk ? "14.8 TiB" : "100 GiB"}
        </text>
        <text
          className="tally"
          data-hot={!isDisk || undefined}
          data-second={isDisk || undefined}
          x={right}
          y={chip.y + 22}
          textAnchor="end"
        >
          {n}
        </text>
        <text className="tick" x={right} y={chip.y + 41} textAnchor="end">
          {isDisk ? (n === 1 ? "disk read" : "disk reads") : "cache hits"}
        </text>
      </>
    );
  };
  const countBox = (chip: Box) => ({
    x: chip.x + chip.w - 101,
    y: chip.y + 7,
    w: 87,
    h: 39,
  });
  return (
    <>
      <Ground box={{ x: 0, y: 0, w: width, h: 382 }} />
      <Flows
        lines={[
          lane("query", [a, 39], [b - 2.5, 39]),
          lane("rows", [b, 59], [a + 2.5, 59]),
          lane("check", [x, 79], [x, ram.y - 2.5]),
          lane("page", [back, ram.y], [back, 81.5]),
          lane("miss", [x, ram.y + ram.h], [x, drive.y - 2.5], true),
          lane("fetch", [back, drive.y], [back, ram.y + ram.h + 2.5], true),
        ]}
      />
      <Connector work="app" name="App" box={app} />
      <text className="etched" x={(a + b) / 2} y={25}>
        SELECT
      </text>
      <text className="role" textAnchor="middle" x={(a + b) / 2} y={81}>
        Rows
      </text>
      <Processor
        name="mysqld"
        box={cpu}
        hot={elapsed > 690 && elapsed < duration}
      />
      <text className="role" x={x - 18} y={115} textAnchor="end">
        Check cache
      </text>
      <text className="role" x={middle(cpu)} y={115} textAnchor="middle">
        Page
      </text>
      <Memory box={ram} />
      <Chip box={pool} name="InnoDB buffer pool" />
      {tally(pool, hits, false)}
      <text className="role" x={x - 18} y={269} textAnchor="end">
        Cache miss
      </text>
      <text className="role" x={middle(cpu)} y={269} textAnchor="middle">
        Page
      </text>
      <Drive box={drive} />
      <Chip box={file} name="Data on disk" />
      {tally(file, disk, true)}
      <ReadGrid l={l} checked={checked} hits={hits} disk={disk} />
      <Spots
        focus={focus}
        boxes={{
          query: { x: cpu.x - 6, y: 17, w: cpu.w + 12, h: 62 },
          hits: countBox(pool),
          misses: countBox(file),
        }}
      />
    </>
  );
}

export function HitRate() {
  const live = useReads();
  return (
    <Stage<Source, Reads, Scale>
      label="Queries reach mysqld. Each mark represents a page read. The 100 GiB buffer pool supplies 987 of the 1,000 reads. InnoDB fetches the other 13 pages from disk."
      live={live}
      layouts={{ wide: wideScale, narrow: narrowScale }}
      draw={(l) => <Lookups l={l} state={live.state} />}
    >
      <Button replays working={live.state.busy} onClick={live.play}>
        Read 1,000 pages
      </Button>
    </Stage>
  );
}

/* ---- One lookup ---- */

const ages = ["This week", "Last year"] as const;
type Age = (typeof ages)[number];
const levels = ["Root", "Branch", "Branch", "Leaf"];
const sizes = ["1", "1,000", "1 million", "1 billion"];
type Step = `level ${number}`;
interface Found extends Live<Step> {
  age: Age;
  read: number;
  pulse: number;
}

/** A single primary-key path. Both examples visit four pages. Only the
 * last page can differ in where the lookup finds it. */
function lookup(age: Age, level: number, pulse = 0) {
  const recent = age === "This week";
  const steps = [
    "Read the root of the index from memory.",
    "The root selects one of 1,000 branch pages.",
    "That branch selects one of a million pages.",
    recent
      ? "The leaf with this week’s row is in memory."
      : "The leaf with last year’s row needs a disk read.",
  ];
  const read = level + Number(level === 0 || pulse >= 1);
  const focus: Step | null =
    level === 0 || pulse >= 1 ? `level ${level}` : null;
  const says =
    read === 4
      ? recent
        ? "Four pages from memory, none from disk."
        : "Three pages in memory, one from disk. It can take about ten times as long."
      : steps[level]!;
  return { age, read, pulse, focus, says };
}
const found: Found = {
  ...lookup("Last year", 3, 2),
  lines: [],
  flights: [],
  busy: false,
};

function useLookup() {
  const { state, set, run, stop } = useServer<Step, Found>(found);
  const walk = async ({ pause, over }: Tools<Step>, age: Age) => {
    set(lookup(age, 0));
    await pause(1380);
    for (const level of [1, 2, 3]) {
      const ms = level === 3 && age === "Last year" ? 1850 : 1110;
      await over(ms + ending, (t) =>
        set(lookup(age, level, eventAt(t * (ms + ending), ms))),
      );
      await pause(275);
    }
  };
  return {
    state,
    stop,
    again: () => {
      stop();
      set(lookup("This week", 0));
    },
    play: () =>
      void run(async (tools) => {
        await walk(tools, "This week");
        await tools.pause(1500);
        await walk(tools, "Last year");
      }),
    look: (age: Age) => run((tools) => walk(tools, age)),
  };
}

const narrowTree = {
  width: 342,
  height: 423,
  tree: 72,
  count: 186,
  source: 281,
  spacing: 28,
};
const wideTree = {
  ...narrowTree,
  width: 644,
  tree: 159,
  count: 356,
  source: 534,
  spacing: 55,
};
type Tree = typeof narrowTree;
/** Show a few alternatives beside each chosen page. Only the selected
 * branch expands. The middle column gives the size of the whole level. */
function Depth4({ l, state }: { l: Tree; state: Found }) {
  const { age, read, focus, pulse } = state;
  const recent = age === "This week";
  const { width, tree, count, source, spacing } = l;
  const page = (level: number, i: number): Box => {
    const selected = i === 0;
    const w = selected ? 66 : 20;
    const direction = recent ? 1 : -1;
    const x =
      level === 0
        ? tree
        : tree +
          direction * (selected ? spacing : i === 1 ? -22 : -22 - spacing);
    return { x: x - w / 2, y: 84 + level * 74, w, h: 32 };
  };
  const lines: Line[] = [];
  const skipped: Point[][] = [];
  for (const level of [1, 2, 3]) {
    const parent = page(level - 1, 0);
    const from: Point = [middle(parent), parent.y + parent.h];
    for (const i of [0, 1, 2]) {
      const child = page(level, i);
      const route = fallOf(
        from,
        [middle(child), child.y - (i === 0 ? 2 : 0)],
        5,
      );
      if (i > 0) {
        skipped.push(route);
        continue;
      }
      const active =
        read === level || (read === level + 1 && focus === `level ${level}`);
      lines.push({
        points: route,
        second: !recent && level === 3,
        lit: read > level ? 1 : 0,
        trace: true,
        bare: true,
        events: active && pulse > 0 && pulse < 2 ? [pulse] : [],
      });
    }
  }
  const disk = Number(!recent && read === 4);
  return (
    <g data-busy={state.busy || undefined}>
      <Screen
        box={{ x: 0, y: 0, w: width, h: l.height }}
        title="Primary-key lookup"
        note={age}
      />
      {(
        [
          [tree, "B+ tree"],
          [count, "Pages in level"],
          [source, "Read from"],
        ] as const
      ).map(([x, title]) => (
        <text key={title} textAnchor="middle" className="tick" x={x} y={61}>
          {title}
        </text>
      ))}
      {skipped.map((points, i) => (
        <path key={i} className="branch" d={pathOf(points)} />
      ))}
      <Flows lines={lines} />
      {levels.map((name, level) => {
        const b = page(level, 0);
        const seen = level < read;
        const cold = !recent && level === 3;
        const y = b.y + 20;
        return (
          <g key={level} data-level={level}>
            {level > 0 &&
              [1, 2].map((i) => <Tile key={i} plain box={page(level, i)} />)}
            <Tile box={b} read={seen} second={seen && cold}>
              {name}
            </Tile>
            <text
              x={count}
              y={y}
              textAnchor="middle"
              className="typed"
              data-small
            >
              {sizes[level]}
            </text>
            <text
              x={source + (seen ? 10 : 0)}
              y={y}
              className="tick"
              textAnchor="middle"
              data-hot={(seen && !cold) || undefined}
              data-second={(seen && cold) || undefined}
              data-source
            >
              {seen ? (cold ? "Disk" : "Memory") : "—"}
            </text>
            {seen && <Check small x={source - 24} y={y - 4} />}
            <Spots boxes={{ [`level ${level}`]: close(b) }} focus={focus} />
          </g>
        );
      })}
      <path className="rule" d={`M16 365H${width - 16}`} />
      <text className="title" x={16} y={399}>
        {read} {read === 1 ? "page" : "pages"} read
      </text>
      <text
        className="tick"
        data-hot
        x={width / 2 + 6}
        y={399}
        textAnchor="middle"
      >
        {read - disk} in memory
      </text>
      <text
        className="tick"
        data-second
        x={width - 16}
        y={399}
        textAnchor="end"
      >
        {disk} from disk
      </text>
    </g>
  );
}

/** The pages of an index, and the way one lookup takes through them. */
export function Depth() {
  const { look, ...live } = useLookup();
  return (
    <Stage<Step, Found, Tree>
      label={`In this example a lookup reads the root, one of a thousand pages and one of a million. All three are in memory. The fourth page, one of a billion, holds the row. ${live.state.age === "This week" ? "This week’s row is in memory too." : "Last year’s row needs a disk read."}`}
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
