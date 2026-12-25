import { Choice } from "~/pieces";
import { around, Screen, Typed, type Text } from "~/pieces/screen";
import {
  Arrow,
  centerOf,
  middle,
  Packet,
  Row,
  Spot,
  Stage,
  Table,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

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
const people = ["seattle", "newYork"] as const;
type Person = (typeof people)[number];
const names: Record<Region | Person, string> = {
  OR: "Oregon",
  TX: "Texas",
  VA: "Virginia",
  seattle: "Seattle",
  newYork: "New York",
};
/**
 * Where they are on the map. LinkedIn names Hillsboro in Oregon. For the other
 * two it names only the state.
 */
const sites: Record<Region | Person, Point> = {
  OR: project(45.5, -123),
  TX: project(32.9, -97),
  VA: project(39, -77.5),
  seattle: project(47.6, -122.3),
  newYork: project(40.7, -74),
};

type Way = "near" | "home" | "down";
/** The versions of account 42, soon after someone has changed it. */
const old = 18;
const newest = 19;
const copies: Readonly<Record<Region, number>> = {
  OR: old,
  TX: newest,
  VA: newest,
};
/** The region that everyone on the account is sent to. */
const homes = { near: null, home: "VA", down: "TX" } as const;
/** A request goes to the nearest region that works, and from there to the home. */
function routeOf(way: Way, person: Person): readonly Region[] {
  const [x, y] = sites[person];
  const far = (region: Region) =>
    Math.hypot(sites[region][0] - x, sites[region][1] - y);
  const [near] = regions
    .filter((region) => way !== "down" || region !== "VA")
    .sort((a, b) => far(a) - far(b));
  const home = homes[way] ?? near!;
  return near === home ? [home] : [near!, home];
}
/** Whether the way of someone ends where the account is behind. */
const isBehind = (way: Way, person: Person) =>
  copies[routeOf(way, person).at(-1)!] < newest;

/** What someone asked for, how far it is, and which version came back. */
interface Asked {
  verb: "GET" | "PUT";
  /** How much of it is typed, from 0 to 1. */
  typed: number;
  /** The regions that it has reached so far. */
  through: readonly Region[];
  got: number | null;
}
const path = " /accounts/42";
const letters = path.length + 3;

/** Two red boxes, to compare what is in them. */
const pairs = { answers: people, versions: ["OR", "TX"] } as const;
type Place = Region | `${Region} name` | Person | keyof typeof pairs;
interface State extends Live<Place> {
  way: Way;
  versions: Readonly<Record<Region, number>>;
  home: Region | null;
  asked: Readonly<Record<Person, Asked | null>>;
}
const done = (way: Way, person: Person, verb: Asked["verb"]): Asked => {
  const through = routeOf(way, person);
  return { verb, typed: 1, through, got: copies[through.at(-1)!] };
};
/** How each way ends. */
const end = (way: Way): State => ({
  lines: [],
  flights: [],
  busy: false,
  way,
  versions: copies,
  home: homes[way],
  asked: {
    seattle: done(way, "seattle", "GET"),
    // New York changed the account before Virginia went down.
    newYork: done(way, "newYork", way === "down" ? "GET" : "PUT"),
  },
  focus: way === "down" ? "versions" : "answers",
  says: {
    near: "Each asks the nearest region, so Seattle misses New York’s change.",
    home: "Both go to Virginia, the home of account 42, so both have version 19.",
    down: "Everyone on account 42 moves to Texas, because Oregon is one version behind.",
  }[way],
});
const fresh: State = {
  ...end("home"),
  versions: { OR: old, TX: old, VA: old },
  asked: { seattle: null, newYork: null },
  focus: null,
  says: "Virginia is the home of account 42. The other regions have a copy.",
};

function useRequests() {
  const { state, now, set, run, stop } = useServer<Place, State>(end("home"));

  const change = (person: Person, asked: Partial<Asked>) =>
    set({
      asked: {
        ...now.current.asked,
        [person]: { ...now.current.asked[person], ...asked },
      },
    });
  const receive = (region: Region) =>
    set({ versions: { ...now.current.versions, [region]: newest } });
  /** Someone types a request, and sends it to the nearest region. */
  const ask = async (
    { over, send }: Tools<Place>,
    person: Person,
    verb: Asked["verb"],
    says: string,
  ) => {
    const { way } = now.current;
    const to = routeOf(way, person)[0]!;
    change(person, { verb, typed: 0, through: [], got: null });
    set({ focus: null, says });
    await over(700, (typed) => change(person, { typed }));
    await send(person, to, verb, {
      ms: 1700,
      second: isBehind(way, person),
      focus: `${to} name`,
    });
    change(person, { through: [to] });
  };
  /** That region sends it on, if the account lives in another one. */
  const pass = async ({ send }: Tools<Place>, person: Person, says: string) => {
    const [near, home] = routeOf(now.current.way, person);
    set({ says });
    await send(near!, home!, "GET", { ms: 2200, focus: `${home!} name` });
    change(person, { through: [near!, home!] });
  };
  const answer = async (
    { send }: Tools<Place>,
    person: Person,
    says: string,
    ms = 2000,
  ) => {
    const { way, versions } = now.current;
    const from = routeOf(way, person).at(-1)!;
    set({ says });
    await send(from, person, `version ${versions[from]}`, {
      ms,
      second: isBehind(way, person),
      focus: person,
    });
    change(person, { got: versions[from] });
  };

  /** New York changes the account, and Oregon doesn't have the change yet. */
  const save = async (tools: Tools<Place>) => {
    const { look, send } = tools;
    await look("VA name", fresh.says, 2400);
    await ask(tools, "newYork", "PUT", "New York saves a change.");
    receive("VA");
    change("newYork", { got: newest });
    await look("VA", "Now Virginia has version 19.");
    set({ says: "The copies follow a little later. Texas gets version 19." });
    await send("VA", "TX", `version ${newest}`, { ms: 1900 });
    receive("TX");
    await look(
      "OR",
      "Oregon hasn’t got it yet. It still has version 18.",
      2000,
    );
  };
  const stories: Record<Way, (tools: Tools<Place>) => Promise<void>> = {
    near: async (tools) => {
      await ask(
        tools,
        "seattle",
        "GET",
        "Seattle asks the nearest region, which is Oregon.",
      );
      await tools.look("OR", "New York’s change isn’t there yet.", 1700);
      await answer(tools, "seattle", "So Oregon answers with version 18.");
    },
    home: async (tools) => {
      await ask(
        tools,
        "seattle",
        "GET",
        "Seattle’s request arrives in Oregon, the nearest region.",
      );
      await pass(
        tools,
        "seattle",
        "Account 42 lives in Virginia, so Oregon sends the request there.",
      );
      await answer(tools, "seattle", "Virginia answers with version 19.", 2400);
    },
    down: async (tools) => {
      const { look } = tools;
      await look(
        "VA name",
        "Virginia is down. Another region has to take over.",
      );
      await look("OR", "Oregon is running, but it is one version behind.");
      set({ home: "TX" });
      await look("TX name", "Texas has version 19, so account 42 moves there.");
      const first = "New York’s requests go to Texas now.";
      await ask(tools, "newYork", "GET", first);
      await answer(tools, "newYork", first, 1700);
      await ask(
        tools,
        "seattle",
        "GET",
        "Seattle’s requests still arrive in Oregon.",
      );
      await pass(tools, "seattle", "Oregon sends them on to Texas too.");
      await answer(tools, "seattle", "So both get version 19.");
    },
  };

  return {
    state,
    again: () => set(fresh),
    play: () =>
      void run(async (tools) => {
        await save(tools);
        await stories.home(tools);
        set({ ...end("home"), busy: true });
      }),
    stop,
    choose: (way: Way) =>
      run(async (tools) => {
        const down = way === "down";
        const saved = done("home", "newYork", "PUT");
        set({
          ...end(way),
          home: down ? null : homes[way],
          asked: {
            seattle: null,
            // Nothing leads to a region that is down.
            newYork: down ? { ...saved, through: [] } : saved,
          },
          busy: true,
        });
        await stories[way](tools);
        set({ ...end(way), busy: true });
      }),
  };
}

interface Layout {
  width: number;
  height: number;
  /** Where the land is, and how wide. */
  land: { x: number; y: number; w: number };
  screens: Readonly<Record<Person, Box>>;
  table: { w: number; h: number };
  small: boolean;
}
const heightOf = (w: number) => ((bottom - top) / (right - left)) * w;
const wide: Layout = {
  width: 644,
  height: 116 + Math.ceil(heightOf(500)),
  land: { x: 72, y: 116, w: 500 },
  screens: {
    seattle: { x: 0, y: 0, w: 190, h: 86 },
    newYork: { x: 454, y: 0, w: 190, h: 86 },
  },
  table: { w: 150, h: 54 },
  small: false,
};
const narrow: Layout = {
  width: 342,
  height: 129 + Math.ceil(heightOf(342)),
  land: { x: 0, y: 129, w: 342 },
  screens: {
    seattle: { x: 0, y: 0, w: 165, h: 86 },
    newYork: { x: 177, y: 0, w: 165, h: 86 },
  },
  table: { w: 112, h: 52 },
  small: true,
};
const onMap = ({ land }: Layout, [x, y]: Point): Point => {
  const scale = land.w / (right - left);
  return [land.x + (x - left) * scale, land.y + (y - top) * scale];
};
const landOf = (l: Layout) =>
  `M${border.map((p) => onMap(l, p).map((n) => n.toFixed(1))).join("L")}Z`;
const lands = { wide: landOf(wide), narrow: landOf(narrow) };
/** The table of a region, around the place where it is. */
const tableOf = (l: Layout, region: Region): Box => {
  const [x, y] = onMap(l, sites[region]);
  const { w, h } = l.table;
  return {
    x: Math.min(Math.max(x - w / 2, 0), l.width - w),
    y: y - h / 2,
    w,
    h,
  };
};
const textOf = (l: Layout, person: Person): Text => ({
  x: l.screens[person].x + 16,
  y: l.screens[person].y + 48,
  small: l.small,
});
const isRegion = (place: string): place is Region =>
  regions.includes(place as Region);

/** From one place to the next. What passes Oregon goes along its name. */
function wayOf(l: Layout, from: string, to: string): readonly Point[] {
  if (!isRegion(from)) {
    const screen = l.screens[from as Person];
    const table = tableOf(l, to as Region);
    const low = screen.y + screen.h;
    return to === "TX"
      ? [
          [screen.x + 24, low],
          [table.x + table.w * 0.7, table.y],
        ]
      : [
          [middle(table), low],
          [middle(table), table.y],
        ];
  }
  const start = tableOf(l, from);
  if (isRegion(to)) {
    const table = tableOf(l, to);
    if (from === "VA") return [centerOf(start), centerOf(table)];
    return [
      [start.x + start.w, start.y + 13],
      to === "TX"
        ? [table.x + table.w * 0.2, table.y]
        : [table.x, table.y + table.h / 2],
    ];
  }
  // An answer goes back the way that the request came.
  if (to === "newYork" || from === "OR") return wayOf(l, to, from).toReversed();
  const oregon = tableOf(l, "OR");
  return [
    ...wayOf(l, "OR", from).toReversed(),
    [middle(oregon), oregon.y + 13],
    ...wayOf(l, to, "OR").toReversed(),
  ];
}

const rowOf = (box: Box): Box => ({ ...box, y: box.y + 5 });
/** What the red boxes are around. */
function spotsOf(l: Layout, focus: Place): Box[] {
  if (focus === "answers" || focus === "versions")
    return pairs[focus].flatMap((place) => spotsOf(l, place));
  if (focus === "seattle" || focus === "newYork")
    return [around(textOf(l, focus), 1, 10)];
  const { x, y, w, h } = tableOf(l, focus.slice(0, 2) as Region);
  const inside = { x: x + 6, w: w - 12 };
  return [
    isRegion(focus)
      ? { ...inside, y: y + 32, h: h - 40 }
      : { ...inside, y: y + 8, h: 12 },
  ];
}

function Country({ l, state }: { l: Layout; state: State }) {
  const { way, versions, home, asked, flights, focus } = state;
  const read = (region: Region) =>
    people.some(
      (person) =>
        asked[person]?.got != null && asked[person].through.at(-1) === region,
    );
  const trips = flights.map(({ from, to, ...rest }) => ({
    ...rest,
    key: `${from} ${to}`,
    points: wayOf(l, from, to),
  }));
  return (
    <>
      <path className="board" d={l.small ? lands.narrow : lands.wide} />
      {people.map((person) =>
        asked[person]?.through.map((to, i, all) => {
          const [start, stop] = wayOf(l, all[i - 1] ?? person, to);
          return (
            <Arrow
              key={person + to}
              points={[start!, stop!]}
              second={isBehind(way, person)}
            />
          );
        }),
      )}
      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      {people.map((person) => {
        const { verb, typed, got } = asked[person] ?? { typed: 0, got: null };
        return (
          <g key={person}>
            <Screen box={l.screens[person]} title={names[person]} />
            <Typed
              {...textOf(l, person)}
              lines={[
                { words: [`${verb ?? "GET"}${path}`] },
                {
                  answer: true,
                  words: [
                    {
                      text: `version ${got}`,
                      hot: got === newest,
                      second: got === old,
                    },
                  ],
                },
              ]}
              typed={got ? Infinity : Math.round(typed * letters)}
              cursor={typed > 0 && typed < 1}
            />
          </g>
        );
      })}
      {regions.map((region) => {
        const box = tableOf(l, region);
        const down = way === "down" && region === "VA";
        return (
          <g key={region} data-down={down || undefined}>
            <Table
              box={box}
              name={names[region]}
              note={
                down
                  ? "down"
                  : region === home
                    ? "home"
                    : region === "OR" && versions.OR < versions.TX
                      ? "1 behind"
                      : undefined
              }
              inset={l.small ? 8 : 12}
            />
            <Row
              box={rowOf(box)}
              line={0}
              text={`version ${versions[region]}`}
              hot={read(region)}
              second={versions[region] < newest}
              small={l.small}
            />
          </g>
        );
      })}
      {focus && spotsOf(l, focus).map((box, i) => <Spot key={i} box={box} />)}
      {trips.map(({ key, points, at, second, text }) => (
        <Packet
          key={key}
          {...{ points, at, second, text }}
          w={text.length * 8 + 16}
        />
      ))}
    </>
  );
}

/** Three regions, and two people who work on the same account. */
export function Regions() {
  const { choose, ...live } = useRequests();
  return (
    <Stage<Place, State, Layout>
      label="A map of the United States with a copy of account 42 in Oregon, Texas and Virginia. Someone in Seattle and someone in New York work on it."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Country l={l} state={live.state} />}
    >
      <Choice<Way>
        label="How a request is sent"
        options={[
          { value: "near", label: "Nearest region" },
          { value: "home", label: "Home region" },
          { value: "down", label: "Virginia is down" },
        ]}
        value={live.state.way}
        onChange={(way) => void choose(way)}
      />
    </Stage>
  );
}
