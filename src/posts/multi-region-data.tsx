import { Choice } from "~/pieces";
import { around, Check, Screen, Typed } from "~/pieces/screen";
import {
  bendOf,
  close,
  curveOf,
  fallOf,
  lineOf,
  middle,
  Row,
  Spots,
  Stage,
  Table,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import { eventAt, Flows, System, type Line } from "~/pieces/systems";

/**
 * The lower 48 states, from Cape Flattery along the northern border and around,
 * as longitude and latitude. About 130 points give context, not borders.
 */
const OUTLINE =
  "-124.7,48.4 -123.1,48.2 -122.8,49 -116,49 -110,49 -104,49 -97.2,49 -95.2,49 -94.6,48.7 -93,48.6 -91.5,48.1 -89.6,48 -91.2,47.1 -92.1,46.8 -90.9,46.9 -90.4,46.6 -89,46.95 -88,47.45 -88.4,46.9 -87.4,46.5 -86,46.65 -84.9,46.75 -84.4,46.5 -84,46 -84.7,45.95 -85.6,46.05 -86.6,45.85 -87.6,45.1 -88,44.55 -87.2,45.15 -87.6,44.2 -87.9,43 -87.6,41.8 -87.1,41.65 -86.4,42.2 -86.25,43.1 -86.5,43.8 -86.2,44.7 -85.5,45.15 -84.75,45.75 -83.5,45.3 -83.3,44.3 -83.9,43.7 -82.95,44.05 -82.45,43 -83.1,42.2 -83.4,41.7 -82.5,41.4 -81.7,41.5 -80.2,42.1 -78.9,42.85 -79,43.27 -77.5,43.27 -76.4,43.5 -76.2,44 -74.8,45 -71.5,45 -70.8,45.35 -70.1,46.5 -69.2,47.45 -68.3,47.35 -67.8,47.05 -67.8,45.7 -67,44.85 -68.6,44.3 -70.2,43.6 -70.8,42.8 -71,42.3 -70.6,41.95 -70.2,42.05 -69.95,41.65 -70.7,41.55 -72.9,41.2 -72,41.05 -73.95,40.58 -74.1,39.75 -74.9,38.95 -75.5,39.4 -75.1,38.6 -75.95,37.2 -76,36.85 -75.5,35.25 -76.5,34.65 -77.9,33.9 -79.2,33.15 -80.9,32.05 -81.4,30.7 -80.55,28.45 -80.05,26.8 -80.3,25.35 -81.1,25.2 -81.8,26.1 -82.8,27.8 -82.7,28.8 -84,30.1 -85.3,29.7 -86.3,30.4 -88.1,30.3 -89.6,30.2 -89.1,29.1 -90.2,29.15 -91.4,29.5 -93.8,29.7 -94.8,29.3 -96.2,28.4 -97.2,27.6 -97.2,25.95 -99.1,26.4 -99.6,27.6 -101,29.4 -102.3,29.85 -103.2,29 -104.6,29.7 -106.5,31.75 -108.2,31.75 -108.2,31.35 -111.1,31.35 -114.8,32.5 -117.1,32.55 -118.4,33.8 -120.6,34.55 -121.9,36.6 -122.5,37.75 -123.8,39.3 -124.35,40.4 -124.1,41.8 -124.5,42.85 -124,44.7 -123.95,46.2";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Albers' equal-area projection, with the usual settings for the United States. */
const project = (() => {
  const [south, north, middle] = [rad(29.5), rad(45.5), rad(37.5)];
  const cone = (Math.sin(south) + Math.sin(north)) / 2;
  const c = Math.cos(south) ** 2 + 2 * cone * Math.sin(south);
  const radius = (latitude: number) =>
    Math.sqrt(c - 2 * cone * Math.sin(latitude)) / cone;
  return (latitude: number, longitude: number): Point => {
    const turn = cone * rad(longitude + 96);
    const r = radius(rad(latitude));
    return [r * Math.sin(turn), r * Math.cos(turn) - radius(middle)];
  };
})();
const border = OUTLINE.split(" ").map((pair) => {
  const [longitude, latitude] = pair.split(",").map(Number);
  return project(latitude!, longitude!);
});
const sides = [0, 1].map((axis) => {
  const all = border.map((p) => p[axis]!);
  return [Math.min(...all), Math.max(...all)] as const;
});
const [[left, right], [top, bottom]] = sides as [Point, Point];

const regions = ["OR", "TX", "VA"] as const;
type Region = (typeof regions)[number];
const readers = ["seattle", "denver"] as const;
const people = [...readers, "newYork"] as const;
type Reader = (typeof readers)[number];
type Person = (typeof people)[number];
const names: Record<Region | Person, string> = {
  OR: "Oregon",
  TX: "Texas",
  VA: "Virginia",
  seattle: "Seattle",
  denver: "Denver",
  newYork: "New York",
};
type Rule = "random" | "near" | "down";
type Place = Person | Region;
type Replica = "TX" | "OR";
type Stops = Readonly<Record<Reader, Replica>>;
const near: Stops = { seattle: "OR", denver: "TX" };
const example: Stops = { seattle: "TX", denver: "OR" };

/** Playback time, in milliseconds. The writer can get its reply before either
 * replica has caught up. Keep the reply at the version the server actually read. */
const saved = 1450;
const copy = { TX: [1900, 4100], OR: [2200, 14300] } as const;
const failure = 8730;
const takeover = 9780;
const end = 15100;
function version(server: Region, t: number, rule: Rule) {
  if (server === "VA") return t >= saved ? 19 : 18;
  if (server === "OR" && rule === "down") return 18;
  return t >= copy[server][1] ? 19 : 18;
}
interface Exchange {
  to: Region;
  send: number;
  read: number;
  reply: number;
  received: number;
}
const write: Exchange = {
  to: "VA",
  send: 660,
  read: saved,
  reply: 1580,
  received: 2380,
};
function read(to: Region, send: number): Exchange {
  return {
    to,
    send,
    read: send + 910,
    reply: send + 1070,
    received: send + 1980,
  };
}

interface State extends Live<Place> {
  rule: Rule;
  elapsed: number;
  first: Stops;
}
function requests(
  { first, rule }: Pick<State, "first" | "rule">,
  person: Person,
) {
  const owner = rule === "down" ? "TX" : "VA";
  if (person === "newYork")
    return rule === "down" ? [write, read(owner, 12000)] : [write];
  const offset = person === "seattle" ? 0 : 1;
  return [
    read(first[person], 4270 + offset * 1400),
    read(owner, 10100 + offset * 970),
  ];
}
function moment(rule: Rule, first: Stops, elapsed: number) {
  const down = rule === "down";
  const stale = first.seattle === "OR" ? "Seattle" : "Denver";
  const fresh = first.seattle === "OR" ? "Denver" : "Seattle";
  const say = (says: string, focus: Place | null = null) => ({
    says,
    focus,
    elapsed,
    first,
    rule,
  });
  if (elapsed < saved)
    return say(
      "New York saves a change to account 42 in Virginia.",
      elapsed < write.send ? "newYork" : null,
    );
  if (elapsed < write.received)
    return say("Virginia saves version 19 and replies right away.", "VA");
  if (elapsed < copy.TX[1])
    return say(
      "New York has its reply. Both copies are still on the way.",
      "newYork",
    );
  if (elapsed < 6650)
    return say(
      rule === "near"
        ? "Seattle and Denver read from their nearest servers."
        : "A random draw sends one reader to Texas and the other to Oregon.",
    );
  if (elapsed < failure)
    return say(
      `${fresh} gets 19. Oregon still has 18, so ${stale} gets an older answer.`,
      elapsed < 7650 ? "OR" : stale === "Seattle" ? "seattle" : "denver",
    );
  if (elapsed < takeover)
    return down
      ? say("Virginia goes down. Only Texas has the latest copy.", "TX")
      : say("Now route both reads to Virginia, the owner of account 42.", "VA");
  if (down)
    return elapsed < 14000
      ? say("Texas takes over. Everyone on account 42 now reads from Texas.")
      : say(
          "All three get version 19 from Texas. Oregon is still one version behind.",
          "TX",
        );
  if (elapsed < 13050)
    return say("The owner can return version 19 before Oregon gets its copy.");
  if (elapsed < copy.OR[1])
    return say(
      "Both readers have 19. The copy is still on its way to Oregon.",
      "OR",
    );
  return say(
    `${stale} got 18 from Oregon and 19 from Virginia. Oregon caught up later.`,
    stale === "Seattle" ? "seattle" : "denver",
  );
}

function useRequests() {
  const { state, run, set, stop } = useServer<Place, State>({
    ...moment("random", example, end),
    busy: false,
    flights: [],
    lines: [],
  });
  const start = (rule: Rule, first: Stops) =>
    run(async ({ over }) => {
      set(moment(rule, first, 0));
      await over(end, (t) => set(moment(rule, first, t * end)));
    });
  return {
    state,
    stop,
    again: () => {
      stop();
      set(moment("random", example, 0));
    },
    play: () => void start("random", example),
    // Assign the two replicas without replacement so that both replies are visible.
    choose: (rule: Rule) =>
      start(
        rule,
        rule === "near" || (rule === "random" && Math.random() < 0.5)
          ? near
          : example,
      ),
  };
}

interface Layout {
  width: number;
  height: number;
  small: boolean;
  land: { x: number; y: number; w: number };
  screens: Record<Person, Box>;
  regions: Record<Region, Box>;
  routes: Record<Person, Record<Region, readonly Point[]>>;
  copies: Record<Replica, readonly Point[]>;
}
const heightOf = (w: number) => ((bottom - top) / (right - left)) * w;
function layout(width: number): Layout {
  const small = width < 500;
  const w = small ? 108 : 190;
  const screen = (x: number) => ({ x, y: 0, w, h: 110 });
  const screens = {
    seattle: screen(0),
    denver: screen((width - w) / 2),
    newYork: screen(width - w),
  };
  const server = (x: number, y: number) => ({
    x,
    y,
    w: small ? 106 : 150,
    h: 84,
  });
  const OR = small ? server(1, 193) : server(26, 196);
  const TX = small ? server(115, 331) : server(242, 358);
  const VA = small ? server(235, 244) : server(424, 250);
  const land = small ? { x: 0, y: 202, w: 342 } : { x: 72, y: 181, w: 500 };
  const positions = { seattle: -1, denver: 0, newYork: 1 };
  const route = (p: Person, target: Box): readonly Point[] => {
    const i = positions[p];
    const x = middle(screens[p]);
    const to = middle(target) + i * (small ? 20 : 26);
    const y = 110;
    const bottom = target.y - 1;
    if (Math.abs(to - x) < 50) return fallOf([x, y], [to, bottom]);
    // When both readers ask Virginia, the longer route goes under the
    // shorter one. Only the swapped pair of replicas needs a crossing.
    const lane =
      target === VA ? (p === "seattle" ? 166 : 134) : target === OR ? 163 : 135;
    return bendOf(
      [
        [x, y],
        [x, lane],
        [to, lane],
        [to, bottom],
      ],
      13,
    );
  };
  const paths = (p: Person) => ({
    OR: route(p, OR),
    TX: route(p, TX),
    VA: route(p, VA),
  });
  const edge = VA.x + VA.w - 12;
  return {
    width,
    small,
    height:
      Math.max(land.y + Math.ceil(heightOf(land.w)), TX.y + TX.h + 30) + 27,
    land,
    regions: { OR, TX, VA },
    screens,
    routes: {
      seattle: paths("seattle"),
      denver: paths("denver"),
      newYork: paths("newYork"),
    },
    copies: {
      OR: curveOf([VA.x, VA.y + 50], [OR.x + OR.w + 2, OR.y + 52]),
      TX: bendOf(
        [
          [edge, VA.y + VA.h - 3],
          [edge, TX.y + 52],
          [TX.x + TX.w + 2, TX.y + 52],
        ],
        28,
      ),
    },
  };
}
const wide = layout(644),
  narrow = layout(342);
const onMap = ({ land }: Layout, [x, y]: Point): Point => {
  const scale = land.w / (right - left);
  return [land.x + (x - left) * scale, land.y + (y - top) * scale];
};
const landOf = (l: Layout) =>
  `M${border.map((p) => onMap(l, p).map((n) => n.toFixed(1))).join("L")}Z`;
const lands = { wide: landOf(wide), narrow: landOf(narrow) };

/** The dark sheet of a region, and where its only row is. */
const sheetOf = ({ x, y, w }: Box): Box => ({
  x: x + 9,
  y: y + 45,
  w: w - 18,
  h: 26,
});
const rowIn = ({ y, ...sheet }: Box): Box => ({ ...sheet, y: y - 19 });
/** The same path carries the answer. Hide the first route once the readers
 * switch to the owner, but keep its answer above the new one. */
function trips(l: Layout, state: State): Line[] {
  const { elapsed: t, rule } = state;
  const all: Line[] = [];
  const stopped = rule === "down" && t >= failure;
  const send = (
    points: readonly Point[],
    start: number,
    finish: number,
    second = false,
  ) => {
    const at = eventAt(t - start, finish - start);
    all.push({
      points,
      bare: true,
      second,
      trace: true,
      lit: t >= finish ? 1 : 0,
      events: t > start && at < 2 ? [at] : [],
    });
  };
  for (const r of ["OR", "TX"] as const) {
    if (stopped) all.push({ points: l.copies[r], off: true });
    else send(l.copies[r], copy[r][0], copy[r][1], true);
  }
  for (const person of people) {
    for (const [i, { send: start, to, read, reply, received }] of requests(
      state,
      person,
    ).entries()) {
      if (t < start) continue;
      if (i === 0 && t >= failure && (person !== "newYork" || stopped))
        continue;
      const points = l.routes[person][to];
      if (t < reply || t >= received) send(points, start, read);
      else send(points.toReversed(), reply, received);
    }
  }
  return all;
}

function User({
  l,
  state,
  person,
}: {
  l: Layout;
  state: State;
  person: Person;
}) {
  const box = l.screens[person];
  const t = state.elapsed;
  const calls = requests(state, person);
  const text = { x: box.x + (l.small ? 11 : 16), y: 45, small: l.small };
  const writeOnly = person === "newYork" && calls.length === 1;
  const key = person === "newYork" ? "PUT" : "GET";
  const question = l.small ? `${key} /acct/42` : `${key} /accounts/42`;
  const answered = calls.filter(({ received }) => t >= received);
  const lines = answered.map(({ to, read }) => {
    const v = version(to, read, state.rule);
    const name = l.small ? to : names[to];
    return {
      answer: true,
      words: [
        name.padEnd(l.small ? 5 : 11, "\u00a0"),
        { text: `v${v}`, hot: v === 19, second: v === 18 },
      ],
    };
  });
  const cursor = answered.length;
  const readingAgain = !writeOnly && t >= takeover;
  const focus = state.focus === person;
  return (
    <g data-user={person}>
      <Screen box={box} />
      <g
        transform={`translate(${box.x + 12} 9)`}
        stroke="var(--pieces-page)"
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      >
        <circle cx={7} cy={4.5} r={3.5} />
        <path d="M1 15a6 5 0 0 1 12 0Z" />
      </g>
      <text className="title" x={box.x + 33} y={22}>
        {names[person]}
      </text>
      <Typed
        {...text}
        cursor={false}
        lines={[
          {
            words: [
              readingAgain && person === "newYork"
                ? question.replace("PUT", "GET")
                : question,
            ],
          },
          ...lines,
        ]}
      />
      {answered.map(
        ({ read, to }, i) =>
          version(to, read, state.rule) === 19 && (
            <Check
              key={i}
              small
              x={box.x + box.w - 15}
              y={text.y + 22 * (i + 1) - 4}
            />
          ),
      )}
      <Spots
        focus={focus ? "row" : null}
        boxes={{
          row: around(
            text,
            cursor,
            cursor === 0 ? question.length : l.small ? 8 : 14,
          ),
        }}
      />
    </g>
  );
}

function Country({ l, state }: { l: Layout; state: State }) {
  const { rule, elapsed: t, focus } = state;
  const down = rule === "down" && t >= failure;
  const owner = down ? (t >= takeover ? "TX" : null) : "VA";
  return (
    <>
      <path className="board" d={l.small ? lands.narrow : lands.wide} />
      <Flows lines={trips(l, state)} />
      {people.map((person) => (
        <User key={person} l={l} state={state} person={person} />
      ))}
      {regions.map((r) => {
        const box = l.regions[r],
          sheet = sheetOf(box);
        const off = down && r === "VA";
        const value = version(r, t, rule);
        const late = value === 18 && t >= saved;
        const note = off
          ? "down"
          : r === owner
            ? "owner"
            : late
              ? down
                ? "1 behind"
                : "copying"
              : value === 19
                ? "caught up"
                : "replica";
        const since = t - (r === "VA" ? saved : copy[r][1]);
        const written = value === 19 ? Math.min(1, since / 400) : 1;
        return (
          <g key={r} data-region={r} data-version={value} data-status={note}>
            <System
              kind="database"
              name={names[r]}
              box={box}
              down={off}
              lit={1 - written}
            />
            <Table box={sheet} />
            <Row
              box={rowIn(sheet)}
              line={0}
              text={`version ${value}`}
              before="version 18"
              written={written}
              hot={value === 19 || late}
              second={late}
              small
              roomy
            />
            <text
              className="role"
              data-leads={r === owner || undefined}
              x={middle(box) - (r === "VA" ? 7 : 0)}
              y={box.y + box.h + 19}
              textAnchor="middle"
            >
              {note}
            </text>
            <Spots
              boxes={{ row: close(lineOf(rowIn(sheet), 0)) }}
              focus={focus === r ? "row" : null}
            />
          </g>
        );
      })}
      <g transform={`translate(3 ${l.height - 10})`}>
        <path className="wire" data-lit="" d="M0 0h18" />
        <text className="role" x={25} y={4}>
          Requests and replies
        </text>
        <path className="wire" data-lit="" data-second="" d="M173 0h18" />
        <text className="role" x={198} y={4}>
          Async replication
        </text>
      </g>
    </>
  );
}

export function Regions() {
  const { choose, ...live } = useRequests();
  return (
    <Stage<Place, State, Layout>
      label="Three people share account 42. New York writes to the owner in Virginia. Seattle and Denver each ask a replica, then the owner. Changes reach Texas before Oregon."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Country l={l} state={live.state} />}
    >
      <Choice<Rule>
        label="How to route reads"
        options={[
          { value: "random", label: "Random first" },
          { value: "near", label: "Nearest first" },
          { value: "down", label: "Virginia is down" },
        ]}
        value={live.state.rule}
        onChange={(rule) => void choose(rule)}
      />
    </Stage>
  );
}
