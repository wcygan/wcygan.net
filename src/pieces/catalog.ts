/**
 * One of everything, as small as it can be. The review page shows it and the
 * tests check it, so nothing is in the system without being seen. To make a
 * picture, copy the closest one and change what it says.
 */
import {
  axis,
  bars,
  beads,
  conversation,
  cut,
  ring,
  scale,
  tank,
  tracks,
  tree,
} from "./patterns";
import {
  area,
  cloud,
  coin,
  database,
  field,
  follow,
  gone,
  heart,
  home,
  link,
  list,
  lock,
  machine,
  move,
  person,
  phone,
  px,
  reach,
  record,
  request,
  robot,
  row,
  screen,
  sheet,
  speech,
  state,
  ticket,
  tunnel,
  union,
  type Group,
  type LinkOptions,
  type PieceOptions,
  type Scene,
} from "./scene";
import { space, type View } from "./tokens";

const hot = { paint: "follow" } as const;
const cool = { paint: "second" } as const;
const tall = { ...hot, h: 3 } as const;
const pair = (to: PieceOptions, line: LinkOptions): Group =>
  union(
    row([record("", { id: "a" }), record("", { id: "b", ...to })], {
      gap: space.link,
    }),
    link("a", "b", line),
  );

/** What a piece can be. A shape says what kind of thing it is, and nothing else has it. */
export const things: Readonly<Record<string, (more?: PieceOptions) => Group>> =
  {
    // Plain. Their names are learned.
    Record: (o) => record("", o),
    Machine: (o) => machine("", o),
    Database: (o) => database("", o),
    Request: (o) => request("", { paint: "record", ...o }),
    State: (o) => state("", { w: 1.6, ...o }),
    Sheet: (o) => sheet("", o),
    // Pictures of the thing.
    Person: (o) => person(o),
    Phone: (o) => phone(o),
    Screen: (o) => screen("", o),
    Cloud: (o) => cloud("", o),
    Robot: (o) => robot(o),
    Tunnel: (o) => tunnel(o),
    Home: (o) => home(o),
    Ticket: (o) => ticket("", o),
    Coin: (o) => coin(o),
    Lock: (o) => lock(o),
    Heart: (o) => heart({ paint: "record", ...o }),
    Speech: (o) => speech("", { w: 1.4, ...o }),
  };

/** What a line and a color say. The plain ones say nothing, so most things are plain. */
export const arrows: Readonly<Record<string, Scene>> = {
  Plain: () => pair({}, {}),
  Missing: () => pair(gone, { dashed: true }),
  Follow: () => pair(hot, hot),
  Second: () => pair(cool, cool),
};

export interface Kind {
  scene: Scene;
  /** What the picture says, for readers who cannot see it. */
  label: string;
  view?: View;
}
/** What a picture can show. Each is arranged by what happens in it. */
export const pictures: Readonly<Record<string, Kind>> = {
  List: {
    label: "Four records in order. The last one is new.",
    scene: () => list([1, 2, 3, follow(4)]),
  },
  Route: {
    label: "A person reaches a machine through a cloud.",
    scene: () =>
      union(
        row(
          [
            person({ id: "from" }),
            cloud("", { id: "through" }),
            machine("", { id: "to" }),
          ],
          { gap: space.link },
        ),
        link("from", "through"),
        link("through", "to", hot),
      ),
  },
  Crowd: {
    label: "Forty records. One is far higher than the others.",
    view: "tilted",
    scene: () => field(8, 5, (x, y) => (x === 5 && y === 2 ? tall : {})),
  },
  Talk: {
    label: "A person asks a robot, and the robot answers.",
    scene: () =>
      conversation(
        [[person()], [robot()]],
        [
          { from: 0, to: 1 },
          { from: 1, to: 0, ...hot },
        ],
        { apart: 4, step: 0.9 },
      ),
  },
  Tree: {
    label: "One machine leads to two, and those to four. One way is marked.",
    scene: () => {
      const top = (id: string) => machine("", { id, w: 1 });
      const leaf = (id: string) =>
        request("", { id, paint: id === "g" ? "follow" : "machine" });
      return tree(
        {
          node: top("a"),
          children: [
            {
              node: top("b"),
              children: [{ node: leaf("d") }, { node: leaf("e") }],
            },
            {
              node: top("c"),
              followed: true,
              children: [
                { node: leaf("f") },
                { node: leaf("g"), followed: true },
              ],
            },
          ],
        },
        { across: 0.7, down: 0.62 },
      );
    },
  },
  Tank: {
    label: "A tank that is three quarters full.",
    view: "tilted",
    scene: () => tank(0.75),
  },
  Time: {
    label: "Two heartbeats, one second apart. The next two did not come.",
    scene: () => {
      const at = scale(0, 3, 3.9);
      return union(
        ...[0, 1].map((t) => move(heart(), at(t), 0)),
        ...[2, 3].map((t) => move(heart(gone), at(t), 0)),
        move(
          axis(at, [0, 1, 2, 3], (t) => (t < 3 ? String(t) : "3 s")),
          0,
          0.8,
        ),
      );
    },
  },
  Loop: {
    label: "Three steps that start again after the last one.",
    scene: () => ring([{}, {}, hot]),
  },
  Bars: {
    label: "Three amounts: 90, 60 and 20 milliseconds.",
    scene: () =>
      bars(
        [
          { value: 90, text: "90 ms" },
          { value: 60, text: "60 ms" },
          { value: 20, text: "20 ms", ...hot },
        ],
        { length: px(100), thick: 0.72 },
      ),
  },
  Track: {
    label: "Two on the same way. One is three steps behind.",
    view: "tilted",
    scene: () => tracks([{ at: 5 }, { at: 2 }], { of: 5 }),
  },
  Count: {
    label: "Four of six beads are orange, which is more than half.",
    scene: () => {
      const all = row([beads(4, hot), beads(2)], { gap: 0.1 });
      const [x, y] = all.mid;
      return union(all, cut(x, y - 0.8, y + 0.8, "half"));
    },
  },
  Overlap: {
    label: "Two groups of machines. One machine is in both.",
    scene: () => {
      const three = row(
        ["a", "b", "c"].map((id) =>
          machine("", { id, ...(id === "b" ? hot : {}) }),
        ),
        { gap: 0.8 },
      );
      const around = (...ids: string[]) =>
        area(
          { items: [], box: reach(three, ...ids), mid: [0, 0] },
          { pad: 0.34 },
        );
      return union(around("a", "b"), around("b", "c"), three);
    },
  },
};
