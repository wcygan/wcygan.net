/** Pictures of how much, and how many. */
import {
  axis,
  bars,
  beads,
  captioned,
  columns,
  cut,
  parts,
  scale,
  spans,
  tank,
  tracks,
  tree,
} from "../patterns";
import {
  coins,
  column,
  database,
  field,
  grid,
  line,
  machine,
  move,
  note,
  number,
  onPhone,
  over,
  place,
  px,
  reach,
  request,
  row,
  union,
  type Scene,
} from "../scene";
import { size } from "../tokens";

const follow = { paint: "follow" } as const;

/** Leader Election: five votes, and only one side can pass the middle. */
export const votes: Scene = () => {
  const w = onPhone() ? 0.8 : 0.9;
  const cast = row(
    [beads(3, { w, ...follow }), beads(2, { w, paint: "second" })],
    { gap: 0.1 },
  );
  const [x0, , x1] = cast.box;
  const side = machine("B").box[2] + 0.42;
  const who = (name: string, says: string, x: number) =>
    union(
      place(machine(name), x, 0),
      place(note(says, { align: "middle" }), x, 0.7 + px(18)),
    );
  return union(
    move(cast, 0, -cast.mid[1]),
    cut((x0 + x1) / 2, -0.95, 0.95, note("half", { align: "middle" })),
    who("B", "B leads", x0 - side),
    who("E", "E is one short", x1 + side),
  );
};

/** Replication: how far a copy is behind. */
export const behind: Scene = () =>
  tracks(
    [
      { name: "Primary", at: 6 },
      { name: "Replica A", at: 6 },
      { name: "Replica B", at: 3, behind: "3 writes behind" },
    ],
    { of: 6 },
  );

/** Batching: the same job at half the price. Each coin is $5. */
export const half: Scene = () =>
  captioned(
    [
      [coins(8), "Now, $40"],
      [coins(4, { saved: 4, ...follow }), "Batched, $20"],
    ],
    { gap: 1.1 },
  );

/** Fanout: what one request turns into on its way down. */
export const multiply: Scene = () => {
  const dot = (id: string) => ({ node: request("", { id }), followed: true });
  const calls = tree(
    {
      ...dot("a"),
      children: [0, 1, 2].map((i) => ({
        ...dot(`b${i}`),
        children: [dot(`d${i}0`), dot(`d${i}1`)],
      })),
    },
    { across: 0.56, down: 1.14 },
  );
  const level = (id: string) => (reach(calls, id)[1] + reach(calls, id)[3]) / 2;
  const left = calls.box[0] - 0.62 - size.machine.w / 2;
  const right = calls.box[2] + px(16);
  return union(
    calls,
    place(machine("A"), left, level("a")),
    place(machine("B"), left, level("b0")),
    place(database("DB"), left, level("d00")),
    move(note("1 request"), right, level("a")),
    move(note("3 requests"), right, level("b0")),
    move(note("6 queries", follow), right, level("d00")),
  );
};

/** The Big Database at Work: a few pages take almost every read. */
export const few: Scene = () => {
  const phone = onPhone();
  const [across, down, c, r, high] = phone
    ? [12, 9, 8, 6, 7]
    : [19, 8, 14, 5, 8.6];
  const leaf = { shape: "sheet", w: 0.86, d: 1.02 } as const;
  const pages = field(across, down, (i, j) =>
    i === c && j === r ? { ...leaf, ...follow, h: high } : leaf,
  );
  const words = number("98.7%", "of page reads");
  return union(
    pages,
    move(words, pages.box[0] - words.box[0], pages.box[1] - words.box[1]),
  );
};

/** Database Indexing: rows read by each plan, to scale. */
export const compare: Scene = () =>
  bars(
    [
      { name: "Full scan", value: 1_000_000, text: "1,000,000" },
      { name: "State index", value: 20_087, text: "20,087" },
      { name: "Product index", value: 886, text: "886" },
      { name: "Both in one index", value: 24, text: "24", paint: "follow" },
    ],
    { length: onPhone() ? px(255) : px(420) },
  );

const day = Array.from(
  { length: 24 },
  (_, hour) => 10_000 + 2_000 * Math.sin(((hour - 8) / 24) * 2 * Math.PI),
);
/** The Big Database at Work: reads through a day. */
export const hours: Scene = () => {
  const length = px(onPhone() ? 300 : 590);
  const height = px(onPhone() ? 120 : 150);
  const top = Math.max(...day);
  const at = scale(0, 24, length);
  const peak = day.indexOf(top);
  return union(
    columns(day, {
      length,
      height,
      each: (_, i) => (i === peak ? follow : {}),
    }),
    axis(at, [0, 6, 12, 18, 24], (h) => `${h}:00`),
    place(
      note("12,000 reads a second", { align: "middle" }),
      at(peak + 0.5),
      -height - px(12),
    ),
  );
};

/** Fanout: what a fix did to the traffic. */
export const drop: Scene = () => {
  const phone = onPhone();
  const length = px(phone ? 286 : 580);
  const height = px(130);
  const at = scale(0, 48, length);
  const y = scale(0, 8_000, height);
  const asked = (hour: number) =>
    2_500 + 1_500 * Math.sin(((hour - 6) / 12) * Math.PI);
  // Three points an hour, so a straight line between them looks like a curve.
  const points = (last: number, times: number) =>
    Array.from({ length: last * 3 + 1 }, (_, i) => {
      const hour = i / 3;
      return [at(hour), -y(asked(hour) * times)] as const;
    });
  const fixed = 36;
  return union(
    axis(at, [0, 12, 24, 36, 48], (h) =>
      h % 24 ? "noon" : `day ${h / 24 + 1}`,
    ),
    line(points(48, 1), { weight: 2, round: 0 }),
    line([...points(fixed, 2), [at(fixed), -px(1)], [at(48), -px(1)]], {
      paint: "follow",
      weight: 2.5,
      round: 0,
    }),
    place(
      note("fix deployed", { quiet: true, align: "middle" }),
      at(fixed),
      -height - px(16),
    ),
    place(note("8,000 out", { paint: "follow" }), at(12), -height - px(16)),
    place(note("4,000 in", { quiet: true }), at(12), -y(4_000) - px(13)),
  );
};

/** The Big Database at Work: how full each machine is. */
export const full: Scene = () => {
  const words = (texts: readonly string[], quiet = false) =>
    texts.map((text) => note(text, { quiet, align: "middle" }));
  return grid(
    [
      [2 / 32, 100 / 238, 0.75].map((part) => tank(part)),
      words(["Processors", "Memory", "Disk"]),
      words(["2 of 32 busy", "100 of 238 GiB", "75% full"], true),
    ],
    { gap: [0.9, px(5)], align: "middle" },
  );
};

/** Fanout: 8,000 queries a second became 10. */
export const ratio: Scene = () => {
  const phone = onPhone();
  const [across, down] = phone ? [32, 25] : [50, 16];
  const pitch = px(phone ? 10.4 : 12.6);
  const dot = { w: pitch * 0.82, h: 0.05 } as const;
  const before = Array.from({ length: across * down }, (_, i) =>
    request("", {
      ...dot,
      paint: "record",
      x: (i % across) * pitch,
      y: Math.floor(i / across) * pitch,
    }),
  );
  const after = request("", dot);
  return column(
    [
      over(union(...before), note("8,000 queries a second"), 9),
      over(after, note("10 after the fix"), 9),
    ],
    { gap: 0.5 },
  );
};

/** The parts of a whole, largest first. */
export const whole: Scene = () =>
  parts(
    [
      { name: "TanStack Start", value: 35 },
      { name: "TypeScript", value: 25 },
      { name: "Tailwind CSS", value: 20 },
      { name: "MDX", value: 15 },
      { name: "Tooling", value: 5 },
    ],
    onPhone()
      ? { length: px(250), deep: px(64) }
      : { length: px(610), deep: px(52) },
  );

/** A low and a high for every day. */
export const week: Scene = () => {
  const [high, low] = [
    [74, 76, 79, 83, 88, 90, 85],
    [71, 72, 74, 76, 79, 78, 75],
  ];
  return spans(
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => ({
      name,
      low: low[i]!,
      high: high[i]!,
      ...(i === 5 ? follow : {}),
    })),
    { length: px(onPhone() ? 330 : 560), height: px(170), from: 66, to: 92 },
  );
};
