/** Pictures of things in order, and of what happens when. */
import {
  axis,
  bracket,
  checklist,
  conversation,
  cut,
  lanes,
  scale,
} from "../patterns";
import {
  database,
  follow,
  gone,
  grid,
  heart,
  line,
  link,
  list,
  lock,
  machine,
  move,
  note,
  onPhone,
  over,
  place,
  px,
  reach,
  record,
  request,
  robot,
  row,
  said,
  screen,
  touch,
  union,
  type Group,
  type PieceOptions,
  type Scene,
} from "../scene";
import { size, space } from "../tokens";

/** The Commit Log: after a crash, replay only what the data file missed. */
export const log: Scene = () => {
  const entries = list([
    { text: "1", id: "1" },
    2,
    { text: "3", id: "3" },
    follow(4, { id: "4" }),
    follow(5, { id: "5" }),
    follow(6, { id: "6" }),
  ]);
  const old = reach(entries, "1", "3");
  const recent = reach(entries, "4", "6");
  const y = recent[3] + 0.4;
  const middle = (recent[0] + recent[2]) / 2;
  const db = place(database("DB"), middle, y + 2.2);
  const beside = middle + px(14);
  return union(
    entries,
    bracket(old[0], old[2], y, note("in the data file", { quiet: true })),
    bracket(recent[0], recent[2], y, "", { paint: "follow" }),
    // From these records, straight into the database.
    line(
      [
        [middle, y],
        [middle, db.box[1] - touch()],
      ],
      { arrow: true, paint: "follow" },
    ),
    move(note("only in the log", { paint: "follow" }), beside, y + 0.62),
    db,
    onPhone()
      ? move(
          note(["after a crash,", "replay these"]),
          beside + 0.7,
          y + 2.2 - px(9),
        )
      : move(note("after a crash, replay these"), beside + 0.7, y + 2.2),
  );
};

/** Consensus: the same list on several machines. */
export const copies: Scene = () =>
  grid([
    [machine("A"), list([1, 2, 3, follow(4)]), note("stored")],
    [machine("B"), list([1, 2, 3, follow(4)]), note("stored")],
    [machine("C"), list([1, 2, 3, null]), note("not yet", { quiet: true })],
  ]);

/** Change Data Capture: every reader keeps its own place in one list. */
export const readers: Scene = () => {
  const phone = onPhone();
  const count = phone ? 7 : 9;
  const [search, cache] = phone ? [4, 6] : [5, 8];
  const changes = list(
    Array.from({ length: count }, (_, i) => ({
      text: String(i + 1),
      id: `c${i}`,
    })),
  );
  const at = (i: number) => {
    const [x0, , x1, y1] = reach(changes, `c${i}`);
    return [(x0 + x1) / 2, y1] as const;
  };
  const reader = (name: string, i: number, paint: "follow" | "second") => {
    const [x, y] = at(i);
    const pin = place(request("", { paint, id: name, w: 0.4 }), x, y + 0.95);
    return union(
      pin,
      move(note(name, { align: "middle" }), x, y + 0.95 + px(23)),
      link(name, `c${i}`, { paint, exit: "top", enter: "bottom" }),
    );
  };
  return union(
    over(changes, note("Changes, oldest first", { quiet: true })),
    reader("Search", search, "follow"),
    reader("Cache", cache, "second"),
  );
};

/** Durable Execution: what is written down tells the second worker where to start. */
export const resume: Scene = () => {
  const written = checklist(
    [
      { id: "charge", text: "Charge the card" },
      { id: "provision", text: "Set up the subscription" },
      { id: "receipt", text: "Send the receipt", next: true },
    ],
    { id: "written" },
  );
  const first = machine("1", { ...gone, id: "first", w: 1.36 });
  const other = machine("2", { id: "other", w: 1.36 });
  const done = reach(written, "charge", "provision");
  const next = reach(written, "receipt");
  const [x0, , x1, y1] = written.box;
  const align = onPhone() ? "middle" : "start";
  const crashed = note("crashed", { quiet: true, align });
  const carriesOn = note("carries on", { align });
  if (onPhone()) {
    const [left, right] = [(x0 * 3 + x1) / 4, (x0 + x1 * 3) / 4];
    const y = y1 + space.link + (first.box[3] - first.box[1]) / 2;
    const below = y + 0.68 + px(12);
    return union(
      written,
      place(first, left, y),
      place(other, right, y),
      place(crashed, left, below),
      place(carriesOn, right, below),
      link("first", "written", { exit: "top", enter: "bottom" }),
      link("written", "other", {
        paint: "follow",
        exit: "bottom",
        enter: "top",
      }),
    );
  }
  const x = x1 + 1.1 + 0.68;
  const [early, late] = [(done[1] + done[3]) / 2, (next[1] + next[3]) / 2];
  return union(
    written,
    place(first, x, early - 0.1),
    place(other, x, late + 0.1),
    move(crashed, x + 0.68 + px(10), early - 0.1),
    move(carriesOn, x + 0.68 + px(10), late + 0.1),
    link("first", "written", { exit: "left", enter: "right" }),
    link("written", "other", { paint: "follow", exit: "right", enter: "left" }),
  );
};

/** Failure Detectors: heartbeats, then silence. */
export const timeline: Scene = () => {
  const phone = onPhone();
  const every = phone ? 150 : 100;
  const last = 600;
  const at = scale(0, last, px(phone ? 296 : 580));
  const w = px(phone ? 34 : 44);
  const times = Array.from({ length: last / every + 1 }, (_, i) => i * every);
  const [heard, limit] = phone ? [150, 450] : [200, 500];
  const y = w / 2 + 0.24;
  return union(
    ...times.filter((t) => t <= heard).map((t) => move(heart({ w }), at(t), 0)),
    ...times
      .filter((t) => t > heard && t < limit)
      .map((t) => move(heart({ ...gone, w }), at(t), 0)),
    bracket(at(heard), at(limit), -w / 2 - 0.24, "300 ms without a heartbeat", {
      above: true,
    }),
    cut(at(limit), -w / 2 - 0.24, y),
    move(note("suspect it", { paint: "follow" }), at(limit) + px(8), 0),
    move(
      axis(at, times, (t) => (t === last ? `${t} ms` : String(t))),
      0,
      y,
    ),
  );
};

/** Connection Pooling: every connection is busy, so the next request waits. */
export const busy: Scene = () => {
  const slow = (from: number) => [
    { from, to: from + 30, text: "30 s", paint: "follow" as const },
  ];
  return lanes(
    [
      { name: "Connection 1", short: "1", spans: slow(0) },
      { name: "Connection 2", short: "2", spans: slow(3) },
      { name: "Connection 3", short: "3", spans: slow(6) },
      { name: "Connection 4", short: "4", spans: slow(8) },
      {
        name: "Next request",
        short: "next",
        loose: true,
        spans: [
          { from: 10, to: 30, missing: true, text: "waits 20 s" },
          { from: 30, to: 32 },
        ],
      },
    ],
    {
      from: 0,
      to: 40,
      length: px(onPhone() ? 270 : 490),
      ticks: [0, 10, 20, 30, 40],
      write: (t) => `${t} s`,
    },
  );
};

/** LLM Tool Calling: the model asks, and your code does the work. */
export const talk: Scene = () => {
  const phone = onPhone();
  const k = phone ? 0.78 : 1;
  const say = (long: string, short: string) => (phone ? short : long);
  return conversation(
    [
      [robot({ w: size.robot.w * k }), "Model"],
      [machine("", { w: size.machine.w * k }), "Your code"],
      [screen("ls", { w: size.screen.w * k, name: false }), "Tool"],
    ],
    [
      { from: 1, to: 0, text: say("Which files are in src?", "a question") },
      {
        from: 0,
        to: 1,
        text: say('list_directory("src")', "list files"),
        paint: "follow",
      },
      { from: 1, to: 2, text: say("runs it", "run it"), paint: "follow" },
      { from: 2, to: 1, text: say("three file names", "3 names") },
      { from: 1, to: 0, text: say("three file names", "3 names") },
      { from: 0, to: 1, text: say("an answer in words", "an answer") },
    ],
    { apart: px(phone ? 134 : 236), step: px(41) },
  );
};

/** Two databases below the machine that asks them both to save. */
export function pair(
  head: PieceOptions,
  side: (name: "A" | "B") => { value: PieceOptions; lock: PieceOptions },
): Group {
  const one = (name: "A" | "B") => {
    const { value, lock: held } = side(name);
    return row(
      [
        database(name, { id: name }),
        record("", { id: `${name}-value`, ...value }),
        lock({ id: `${name}-lock`, ...held }),
      ],
      { gap: 0.3 },
    );
  };
  const both = row([one("A"), one("B")], { gap: 0.9 });
  const [a, b] = [reach(both, "A"), reach(both, "B")];
  const middle = (a[0] + b[2]) / 2;
  return union(
    both,
    place(machine("", { id: "head", ...head }), middle, a[1] - 2.55),
  );
}
/** Words from one of them. The bubble sits up and to the right of whoever speaks. */
const speaks = (all: Group, id: string, text: string, more: PieceOptions) => {
  const [x0, y0, x1, y1] = reach(all, id);
  const bubble = said(text, { id: `${id} says ${text}`, ...more });
  const high = id === "head" ? 0.4 : 0.63;
  return move(
    bubble,
    (x0 + x1) / 2 + (id === "head" ? 0.66 : 0.28) - bubble.box[0],
    (y0 + y1) / 2 - high - bubble.box[3],
  );
};
/** Distributed Transactions: each moment changes one thing. */
export const promise: readonly Scene[] = [0, 1, 2].map((moment) => () => {
  // Only what is new is orange: first the promises, then the change itself.
  const hot = { paint: "follow" } as const;
  const [before, after] = [
    { A: "800", B: "300" },
    { A: "750", B: "350" },
  ];
  const all = pair({}, (name) => ({
    value:
      moment === 2 ? { text: after[name], ...hot } : { text: before[name] },
    lock: { opacity: moment === 1 ? 1 : 0 },
  }));
  const down = { exit: "bottom", enter: "top", bend: 0.24 } as const;
  const up = { exit: "top", enter: "bottom", bend: 0.76 } as const;
  return union(
    all,
    ...(["A", "B"] as const).map((name) =>
      moment === 1
        ? link(name, "head", { ...up, ...hot })
        : link("head", name, { ...down, ...(moment === 2 ? hot : {}) }),
    ),
    ...(moment === 0
      ? [speaks(all, "head", "Can you save this?", {})]
      : moment === 1
        ? [speaks(all, "A", "Yes", hot), speaks(all, "B", "Yes", hot)]
        : [speaks(all, "head", "Commit", hot)]),
  );
});
