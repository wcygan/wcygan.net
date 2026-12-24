/** Pictures of where things are, and what is near what. */
import { matrix } from "../patterns";
import {
  area,
  comb,
  database,
  group,
  link,
  move,
  note,
  onPhone,
  person,
  place,
  px,
  record,
  request,
  union,
  type Group,
  type Point,
  type Scene,
} from "../scene";
import { usa } from "../usa";

/** Multi-Region Data: a reader in Seattle lands in Oregon. */
export const map: Scene = () => {
  const phone = onPhone();
  const { land, at } = usa(px(phone ? 334 : 620));
  const w = phone ? 0.94 : 1.2;
  const region = (name: string, id: string, where: Point, hot = false) =>
    place(
      database(name, { id, w, h: 0.3, paint: hot ? "follow" : "machine" }),
      where[0],
      where[1],
    );
  // On a phone the two are too close for an arrow, so the reader stands above the border.
  const oregon = at(phone ? 43.4 : 42.6, -120.6);
  const seattle = [oregon[0], at(phone ? 52 : 47.4, -120.6)[1]] as const;
  const you = person({ id: "you" });
  return union(
    land,
    region("OR", "or", oregon, true),
    region("TX", "tx", at(32.6, -97.5)),
    region("VA", "va", at(38.4, -79.2)),
    place(phone ? shrink(you, 0.72) : you, seattle[0], seattle[1]),
    move(
      note("Seattle"),
      seattle[0] + (phone ? 0.36 : 0.48) + px(8),
      seattle[1],
    ),
    link("you-body", "or", {
      paint: "follow",
      over: true,
      exit: "bottom",
      enter: "top",
    }),
  );
};
const shrink = (g: Group, k: number): Group =>
  group(
    g.items.map((i) =>
      i.kind === "piece"
        ? { ...i, x: i.x * k, y: i.y * k, w: i.w * k, d: i.d * k, r: i.r * k }
        : i,
    ),
    g.mid,
  );

/** Embeddings: phrases that mean the same sit close together. */
export const near: Scene = () => {
  const phone = onPhone();
  const [across, down] = phone ? [px(330), px(300)] : [px(600), px(270)];
  const phrases = [
    [0.14, 0.24, "a purring pet", true],
    [0.05, 0.46, "a sleeping cat"],
    [0.15, 0.68, "a tiny puppy"],
    [0.66, 0.08, "a warm drink"],
    [0.6, 0.28, "hot chocolate"],
    [0.62, 0.88, "driving to work"],
  ] as const;
  const ground = area(
    record("", {
      w: (phone ? 0.52 : 0.36) * across,
      d: 0.74 * down,
      opacity: 0,
    }),
    { pad: 0, r: 0.9 },
  );
  return union(
    place(ground, (phone ? 0.23 : 0.155) * across, 0.46 * down),
    ...phrases.map(([x, y, text, hot]) => {
      const dot = place(
        request("", { w: 0.44, paint: hot ? "follow" : "record" }),
        x * across,
        y * down,
      );
      return union(
        dot,
        move(note(text, { quiet: !hot }), x * across + 0.22 + px(8), y * down),
      );
    }),
  );
};

/** Sorting by two questions. */
export const priorities: Scene = () => {
  const phone = onPhone();
  return matrix(
    ["Quick wins", "Big bets", "Fill-ins", "Reconsider"],
    [
      { x: 0.08, y: 0.68, name: "Update docs", paint: "follow" },
      { x: 0.58, y: 0.64, name: "Prototype" },
      { x: 0.75, y: 0.8, name: "Launch" },
      { x: 0.06, y: 0.27, name: "Clean inbox" },
      { x: 0.14, y: 0.12, name: "Rename files" },
      { x: 0.66, y: 0.22, name: "Rewrite" },
    ],
    {
      across: px(phone ? 334 : 600),
      down: px(phone ? 300 : 290),
      low: ["less effort", ""],
      high: ["more effort", ""],
    },
  );
};

/** Who knows after each round, when everyone who knows tells one other machine. */
const rounds = ((): readonly ReadonlySet<number>[] => {
  let seed = 20;
  const pick = () => {
    seed = (seed * 16807) % 2147483647;
    return seed % 36;
  };
  const all = [new Set([14])];
  while (all.length < 7) {
    const know = all[all.length - 1]!;
    all.push(new Set([...know, ...[...know].map(pick)]));
  }
  return all;
})();
/** Gossip Protocols: news moving through a crowd, two rounds at a time. */
export const news: Scene[] = [0, 2, 4].map(
  (round) => () =>
    comb(6, 6, (i) => ({
      id: `m${i}`,
      paint: rounds[round]!.has(i) ? "follow" : "machine",
    })),
);

/** Talking To My Computer: a real thing, drawn in pieces. */
export const keyboard: Scene = () => {
  const rows: readonly (readonly number[])[] = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75],
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
    [1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1],
  ];
  const total = 14.5;
  const keys = rows.flatMap((widths, y) => {
    const spare = total - widths.reduce((a, b) => a + b, 0);
    let x = 0;
    return widths.map((given, i) => {
      const w = given + (i === widths.length - 1 ? spare : 0);
      const option = y === 4 && i === 6;
      const key = record("", {
        x: x + w / 2,
        y: y + 0.5,
        z: 0.24,
        w: w - 0.12,
        d: 0.88,
        h: option ? 0.36 : 0.16,
        r: 0.14,
        paint: option ? "follow" : "record",
      });
      x += w;
      return key;
    });
  });
  const deck = record("", {
    x: total / 2,
    y: 2.5,
    w: total + 0.5,
    d: 5.5,
    h: 0.24,
    r: 0.36,
    paint: "machine",
  });
  return union(deck, ...keys);
};
