import {
  area,
  database,
  field,
  gone,
  grid,
  line,
  link,
  move,
  note,
  onPhone,
  over,
  Picture,
  place,
  px,
  reach,
  record,
  scale,
  sheet,
  tank,
  touch,
  tree,
  union,
  type Branch,
  type PieceOptions,
  type Scene,
} from "~/pieces";
import { size } from "~/pieces/tokens";

const follow = { paint: "follow" } as const;

const regions: Scene = () => {
  const phone = onPhone();
  const names = ["A", "B", "C"] as const;
  const wide = phone ? 2.85 : 3.6;
  const [apart, small] = phone ? [0.62, 1] : [0.78, 1.2];
  const copies = 2.5;
  const one = (name: string, i: number) => {
    const x = i * (wide + (phone ? 0.3 : 0.5));
    const inside = union(
      place(database("", { id: name, ...follow }), x, 0),
      ...[-1, 1].map((side) =>
        place(
          database("", { id: `${name}${side}`, w: small }),
          x + side * apart,
          copies,
        ),
      ),
      place(
        note(`Region ${name}`, { align: "middle" }),
        x,
        copies + small / 2 + px(18),
      ),
    );
    const pad = (wide - (inside.box[2] - inside.box[0])) / 2;
    return union(
      area(inside, { pad }),
      ...[-1, 1].map((side) =>
        link(name, `${name}${side}`, { exit: "bottom", enter: "top" }),
      ),
    );
  };
  const all = union(...names.map(one));
  const top = reach(all, "A")[1] - touch();
  const middle = names.map((name) => {
    const [x0, , x1] = reach(all, name);
    return (x0 + x1) / 2;
  });
  const over = all.box[1] - 0.6;
  const round = [
    [middle[0]!, top],
    [middle[0]!, over],
    [middle[2]!, over],
    [middle[2]!, top],
  ] as const;
  const role = (text: string, y: number) =>
    place(note(text, { align: "end" }), all.box[0] - px(12), y);
  const words = [role("Primary", 0), role("Replicas", copies)].map((g) =>
    move(g, all.box[0] - px(12) - g.box[2], 0),
  );
  return union(
    all,
    ...words,
    line(round, { arrow: true }),
    line([...round].reverse(), { arrow: true }),
    line(
      [
        [middle[1]!, over + touch()],
        [middle[1]!, top],
      ],
      { arrow: true },
    ),
  );
};
export const Regions = () => (
  <Picture
    scene={regions}
    label="Three regions. Each has one primary and two local replicas that copy it, and the three primaries copy each other."
  />
);

const hardware: Scene = () => {
  const words = (texts: readonly string[], quiet = false) =>
    texts.map((text) => note(text, { quiet, align: "middle" }));
  return grid(
    [
      [0.05, 100 / 238, 0.75].map((part) => tank(part)),
      words(["Processors", "Memory", "Disk"]),
      words(["5% of 32 cores", "100 of 238 GiB", "75% full"], true),
    ],
    { gap: [onPhone() ? 0.5 : 1.1, px(5)], align: "middle" },
  );
};
export const Hardware = () => (
  <Picture
    scene={hardware}
    view="tilted"
    label="Each server uses 5% of its 32 cores, gives 100 of its 238 GiB of memory to the cache, and has a disk that is 75% full."
  />
);

const activeData: Scene = () => {
  const phone = onPhone();
  const at = scale(0, 100, px(phone ? 326 : 600));
  const { margin, h } = size.board;
  const [least, most] = [33, 56];
  const cache = record("", {
    x: at(50),
    w: at(100) + margin * 2,
    d: 1 + margin * 2,
    r: size.board.r,
    h,
    paint: "board",
  });
  const part = (from: number, to: number, more: PieceOptions) =>
    record("", { x: at((from + to) / 2), z: h, w: at(to - from), ...more });
  return over(
    union(
      cache,
      part(0, least, follow),
      part(least + 0.8, most, gone),
      move(note("33 to 56 GiB is active"), at(most) + px(12), 0),
    ),
    note("100 GiB cache"),
  );
};
export const ActiveData = () => (
  <Picture
    scene={activeData}
    label="Two weeks of recent rows and the upper levels of every index take 33 to 56 GiB of a 100 GiB cache."
  />
);

/** The whole dataset, 14.8 TiB, in squares of 100 GiB. */
const squares = Math.round((14.8 * 1024) / 100);
const hitRate: Scene = () => {
  const phone = onPhone();
  const across = phone ? 8 : 19;
  const data = field(across, squares / across, (_, __, i) =>
    i === squares - 1 ? { ...follow, id: "cache", h: 7 } : {},
  );
  const [, top, right] = reach(data, "cache");
  const reads = note(
    phone ? ["98.7% of", "page reads"] : "98.7% of page reads",
    { paint: "follow", align: "end" },
  );
  const whole = note(
    phone
      ? ["14.8 TiB, in", "squares of 100 GiB"]
      : "14.8 TiB, in squares of 100 GiB",
    { quiet: true },
  );
  const [x0, , x1, y1] = data.box;
  return union(
    data,
    move(reads, right, top - px(7) - reads.box[3]),
    move(whole, phone ? x0 : x1 - whole.box[2], y1 - px(4) - whole.box[3]),
  );
};
export const HitRate = () => (
  <Picture
    scene={hitRate}
    view="tilted"
    label="All 14.8 TiB, drawn as 152 squares of 100 GiB. One square is in memory, and it answers 98.7% of page reads."
  />
);

/** The pages of an index, and the way one lookup takes through them. */
const depth: Scene = () => {
  const wanted = 5;
  const page = (level: number, i: number) =>
    sheet("", {
      id: `${level} ${i}`,
      w: 0.8,
      ...(i === wanted >> (3 - level) ? follow : {}),
    });
  const branch = (level: number, i: number): Branch => ({
    node: page(level, i),
    followed: i === wanted >> (3 - level),
    children: level < 2 ? [0, 1].map((k) => branch(level + 1, i * 2 + k)) : [],
  });
  const apart = 1.08;
  const down = 0.8;
  const cached = tree(branch(0, 0), { across: apart * 2 - 0.8, down });
  // The leaves are below the edge of what is in memory, and the lines cross it.
  const [left, , , bottom] = reach(cached, "2 0");
  const from = (i: number) => left + 0.4 + (i >> 1) * apart * 2;
  const to = (i: number) => from(i) + (i % 2 ? 0.5 : -0.5) * apart;
  const leaves = Array.from({ length: 8 }, (_, i) => i);
  const top = bottom + down;
  const pages = union(
    cached,
    ...leaves.map((i) => {
      const leaf = page(3, i);
      return place(leaf, to(i), top - leaf.box[1]);
    }),
    ...leaves
      .sort((a, b) => Number(a === wanted) - Number(b === wanted))
      .map((i) =>
        line(
          [
            [from(i), bottom + touch()],
            [from(i), bottom + down / 2],
            [to(i), bottom + down / 2],
            [to(i), top - touch()],
          ],
          i === wanted ? follow : { opacity: 0.55 },
        ),
      ),
  );
  const right = pages.box[2] + px(onPhone() ? 10 : 24);
  const count = (text: string, level: number) => {
    const [, y0, , y1] = reach(pages, `${level} 0`);
    return move(note(text), right, (y0 + y1) / 2);
  };
  const counts = ["1 page", "1,000 pages", "1 million pages"].map(count);
  const [x0, y0, x1] = union(pages, ...counts).box;
  const memory = area(
    { items: [], box: [x0, y0, x1, bottom], mid: [0, 0] },
    { pad: 0.24 },
  );
  return union(
    memory,
    pages,
    ...counts,
    count("1 billion pages", 3),
    move(note("In memory", { quiet: true }), x0, y0 + px(8)),
  );
};
export const Depth = () => (
  <Picture
    scene={depth}
    label="A lookup goes from one page at the top, through a thousand and then a million pages, all in memory, to one of a billion pages on disk."
  />
);
