/** Pictures that put two things side by side. */
import { beads, bracket, captioned, pie, scale, trips } from "../patterns";
import {
  column,
  gone,
  grid,
  line,
  link,
  list,
  machine,
  move,
  note,
  onPhone,
  over,
  person,
  place,
  px,
  reach,
  record,
  row,
  sheet,
  ticket,
  union,
  type Group,
  type Scene,
} from "../scene";
import type { Paint } from "../tokens";

const follow = { paint: "follow" } as const;

/** N+1 Query Problem: ten round trips, or one. */
export const roundTrips: Scene = () => {
  const phone = onPhone();
  const to = 250;
  const shared = {
    at: scale(0, to, px(phone ? 268 : 540)),
    to,
    deep: px(phone ? 46 : 56),
    names: ["app", "database"],
  } as const;
  return column(
    [
      over(trips(10, 250, shared), note("Ten trips, 250 ms"), 10),
      over(
        trips(1, 35, { ...shared, ...follow }),
        note("One trip, 35 ms", follow),
        10,
      ),
    ],
    { gap: 0.6 },
  );
};

/** Conflict-Free Replicated Data Types: keep the larger number in each place. */
export const merge: Scene = () => {
  const quiet = { quiet: true } as const;
  const copy = (
    name: string,
    first: readonly [count: number, paint?: Paint],
    last: readonly [count: number, paint?: Paint],
  ) => [
    note(name),
    ...[first, last].map(([count, paint = "record"]) =>
      beads(count, { paint }),
    ),
  ];
  const added = grid(
    [
      [null, note("A counted", quiet), note("B counted", quiet)],
      copy("Copy A", [3, "follow"], [1]),
      copy("Copy B", [2], [4, "second"]),
      copy("Merged", [3, "follow"], [4, "second"]),
    ],
    { gap: [onPhone() ? 0.6 : 0.9, 0.36] },
  );
  // A line above the last row, like the one above a sum.
  const [x0, , x1, bottom] = added.box;
  const y = bottom - 0.5 - 0.18;
  return union(
    added,
    line(
      [
        [x0, y],
        [x1, y],
      ],
      { weight: 1 },
    ),
  );
};

/** Optimistic Locking: the first save wins, and the second has to look again. */
export const race: Scene = () => {
  const phone = onPhone();
  // Each version lies on the one before it.
  const versions = over(
    union(
      ...["v6", "v7", "v8"].map((text, i) =>
        sheet(text, {
          id: text,
          x: i * 0.94,
          z: i * 0.1,
          paint: i === 2 ? "follow" : "record",
        }),
      ),
    ),
    note("Order 42", { quiet: true }),
  );
  const [x0, , x1, bottom] = reach(versions, "v8");
  const y = bottom + 1.75;
  const [first, next] = [x0 - 0.6, x1 + (phone ? 1 : 1.5)];
  return union(
    versions,
    place(machine("A", { id: "a", w: 1.36 }), first, y),
    place(machine("B", { id: "b", w: 1.36 }), next, y),
    link("a", "v8", { paint: "follow", exit: "top", enter: "bottom" }),
    link("b", "v8", { dashed: true, exit: "top", enter: "right" }),
    place(note("saves first"), first, y + 0.6 + px(16)),
    place(
      note("refused, reads again", { quiet: true }),
      next,
      y + 0.6 + px(16),
    ),
  );
};

/** Ticket Claim Service: two people reach for the same ticket. */
export const claim: Scene = () => {
  const phone = onPhone();
  const w = phone ? 1.25 : 1.4;
  const one = (n: number, more = {}) => ticket(String(n), { w, d: 1, ...more });
  const tickets = list(
    [
      one(5, gone),
      one(6, gone),
      one(7, { id: "seven", paint: "follow" }),
      one(8, gone),
      one(9),
    ],
    { loose: true },
  );
  const [x0, , x1, bottom] = reach(tickets, "seven");
  const y = bottom + 1.55;
  const who = (id: string, side: number, told: string, quiet: boolean) => {
    const x = (x0 + x1) / 2 + side * (phone ? 1.35 : 1.6);
    return [
      place(person({ id }), x, y),
      place(
        note(told, { align: "middle", mono: true, quiet }),
        x,
        y + 0.5 + px(16),
      ),
    ];
  };
  const up = { exit: "top", enter: "bottom", bend: 0.45 } as const;
  return union(
    tickets,
    ...who("first", -1, "true", false),
    ...who("second", 1, "false", true),
    // Side by side on the border, because only one of them gets the ticket.
    link("second", "seven", { ...up, dashed: true, aside: 0.34 }),
    link("first", "seven", { ...up, paint: "follow", aside: -0.34 }),
  );
};

/** Sharding vs. Partitioning: how many pieces a query has to read. */
export const split: Scene = () => {
  const drum = { round: true, paint: "machine", h: 0.42 } as const;
  const on = { z: 0.42, h: 0.27 } as const;
  const hot = { ...on, paint: "follow" } as const;
  const one = union(record("", { ...drum, w: 4 }), pie([on, hot, on]));
  const three = union(
    ...(
      [
        [-1.45, -0.7],
        [1, -1.3],
        [0.35, 1.35],
      ] as const
    ).flatMap(([x, y]) => [
      record("", { ...drum, w: 1.9, x, y }),
      record("", { ...hot, round: true, w: 1.36, x, y }),
    ]),
  );
  const centered = (g: Group): Group => ({
    ...g,
    mid: [(g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2],
  });
  return captioned(
    [
      [centered(one), "Partitions: read 1 of 3"],
      [centered(three), "Shards: read 3 of 3"],
    ],
    { gap: 0.9 },
  );
};

/** Consensus: any two majorities have a machine in common. */
export const overlap: Scene = () => {
  const names = ["A", "B", "C", "D", "E"];
  const five = row(
    names.map((name) =>
      machine(name, {
        id: name,
        w: 1.36,
        ...(name === "C" ? { paint: "follow" } : {}),
      }),
    ),
    { gap: 0.26 },
  );
  const [first, last] = [reach(five, "A", "C"), reach(five, "C", "E")];
  return union(
    five,
    bracket(first[0], first[2], first[1] - 0.34, "one majority", {
      above: true,
    }),
    bracket(last[0], last[2], last[3] + 0.34, "another majority"),
  );
};
