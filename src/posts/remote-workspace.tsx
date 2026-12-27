import { Button, Switch } from "~/pieces";
import { Check, Screen } from "~/pieces/screen";
import {
  close,
  Ground,
  lineOf,
  middle,
  Row,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";
import { effectsOf, Flows, mover, type Going } from "~/pieces/systems";

/** What you ask for, and the steps that it takes. It is an example. */
const task = (n: number) =>
  n
    ? {
        ask: "Add one more test",
        says: "You ask for one more test from your phone.",
        steps: ["Edit sum.test.ts", "$ bun test", `${12 + n} pass, 0 fail`],
      }
    : {
        ask: "Fix the failing test",
        says: "You ask for a fix from your phone.",
        steps: ["Read sum.ts", "Edit sum.ts", "$ bun test", "12 pass, 0 fail"],
      };

type Place =
  | "mac"
  /** What is typed on the phone. */
  | "typed"
  /** The top of the phone, which says whether it has a signal. */
  | "signal"
  /** The newest steps, in the session and on the phone. */
  | "new"
  | "shown";
/** Where things travel. Each way is named after its end. */
type Way = "session" | "phone";
interface Step {
  /** In minutes after nine. */
  time: number;
  text: string;
}
interface State extends Live<Place> {
  /** How many tasks the session has had. */
  tasks: number;
  /** What the session has done, and what it still has to do. */
  log: readonly Step[];
  todo: readonly string[];
  /** How many of its steps the phone has shown. */
  seen: number;
  /** The first of the newest steps. Those are the last one, or all that the phone missed. */
  news: number;
  /** How much of the next task is typed on the phone, from 0 to 1. */
  draft: number;
  signal: boolean;
  /** In minutes after nine. */
  clock: number;
  events: readonly Going<Way>[];
}
/** Some steps take longer than others. */
const minutesOf = (step: string) => (/^(Edit|\$)/.test(step) ? 2 : 1);
const clockOf = (minutes: number) =>
  `${9 + Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
/** "this step" for one of them, and "these three steps" for more. */
const count = (steps: number, one: string, more: string) =>
  steps === 1
    ? `${one} step`
    : `${more} ${["two", "three", "four"][steps - 2] ?? steps} steps`;
const without = (steps: number) =>
  `The phone has no signal, and the session did ${count(steps, "this", "these")} without it.`;

const fresh: State = {
  lines: [],
  flights: [],
  events: [],
  busy: false,
  tasks: 0,
  log: [],
  todo: [],
  seen: 0,
  news: 0,
  draft: 0,
  signal: true,
  clock: 0,
  focus: null,
  says: "The project is on the Mac mini, and you are on a walk.",
};
/** What there is to see before anything moves. */
const half: State = {
  ...fresh,
  tasks: 1,
  log: [`> ${task(0).ask}`, ...task(0).steps].map((text, i) => ({
    time: [1, 2, 4, 6, 7][i]!,
    text,
  })),
  seen: 2,
  news: 2,
  signal: false,
  clock: 7,
  focus: "new",
  says: without(3),
};

function useWalk() {
  const { state, now, set, run, stop } = useServer<Place, State>(half);
  const step = mover<Place, Way, State>(set, { session: 1000, phone: 1000 });

  /** The session does the next thing. */
  const next = () => {
    const { todo, log, seen, news } = now.current;
    const [text, ...rest] = todo;
    const clock = now.current.clock + minutesOf(text!);
    set({
      todo: rest,
      log: [...log, { time: clock, text: text! }],
      clock,
      news: seen === log.length ? seen : news,
    });
  };
  /** It does what is left, and doesn't need the phone for that. */
  const work = async (tools: Tools<Place>, most = Infinity) => {
    const { look, pause } = tools;
    for (let i = 0; i < most && now.current.todo.length; i++) {
      await pause(i ? 1000 : 700);
      next();
      if (now.current.signal) {
        await look(
          "new",
          "The session gets to work, and the phone shows it.",
          800,
        );
        await step(tools, null, ["new", "shown"], {
          to: "phone",
          there: { seen: now.current.log.length },
        });
      } else
        await look(
          "new",
          "The session goes on. It runs on the Mac mini, not on the phone.",
          600,
        );
    }
    const { signal, log, seen, todo } = now.current;
    if (todo.length) return;
    await pause(1200);
    if (signal)
      await look(
        "mac",
        "The phone only shows the session. The work is on the Mac mini.",
        0,
      );
    else await look("new", without(log.length - seen), 0);
  };
  const type = async ({ look, over }: Tools<Place>) => {
    const { tasks, draft } = now.current;
    const { ask, says } = task(tasks);
    await look("typed", says, 500);
    await over(ask.length * 60 * (1 - draft), (at) =>
      set({ draft: draft + (1 - draft) * at }),
    );
  };
  /** Sends what is typed on the phone, if there is a signal. */
  const ask = async (tools: Tools<Place>, says: string | null = null) => {
    const { signal, tasks, log } = now.current;
    if (!signal) {
      await tools.look(
        "typed",
        "Without a signal, the phone can’t send it yet.",
        0,
      );
      return;
    }
    const time = now.current.clock + 1;
    const all = [...log, { time, text: `> ${task(tasks).ask}` }];
    await step(tools, says, ["typed", "new"], {
      to: "session",
      there: {
        log: all,
        // The phone has shown it since it was typed.
        seen: all.length,
        news: log.length,
        draft: 0,
        clock: time,
        tasks: tasks + 1,
        todo: task(tasks).steps,
      },
    });
    await work(tools);
  };
  /** Brings the phone every step that it missed, one after the other. */
  const catchUp = async (tools: Tools<Place>) => {
    const { log, seen, draft, todo } = now.current;
    const missed = log.slice(seen);
    if (!missed.length) return;
    await step(
      tools,
      `It gets ${count(missed.length, "the", "the")} that it missed.`,
      ["new", "shown"],
      ...missed.map((_, i) => ({
        to: "phone" as const,
        wait: i * 600,
        there: { seen: seen + i + 1 },
      })),
    );
    await tools.look(
      "shown",
      "Everything is there. The session never stopped.",
      draft || todo.length ? 2000 : 0,
    );
  };

  /** What happens once the signal has come or gone. */
  const go = async (tools: Tools<Place>) => {
    const { look } = tools;
    const { signal, clock, todo, log, seen } = now.current;
    if (signal) {
      set({ clock: clock + 7 });
      await look("signal", "The phone connects again.", 1500);
      await catchUp(tools);
      if (now.current.draft) {
        await type(tools);
        await ask(tools);
      } else if (todo.length) await work(tools);
    } else if (todo.length) {
      await look("signal", "Then the phone loses its signal.", 1700);
      await work(tools);
    } else if (log.length > seen)
      await look("new", without(log.length - seen), 0);
    else
      await look(
        "signal",
        "The phone has no signal. The session waits on the Mac mini.",
        0,
      );
  };
  /** From now on, the phone misses everything that it hasn't shown yet. */
  const lose = () => set({ signal: false, news: now.current.seen });

  const press = () => {
    // What is going on is done at once, so that no step gets lost.
    while (now.current.todo.length) next();
    const { signal, log, seen } = now.current;
    set({ events: [], seen: signal ? log.length : seen });
    return run(async (tools) => {
      await type(tools);
      await ask(tools);
    });
  };
  const turn = (signal: boolean) => {
    set({ events: [] });
    if (signal) set({ signal });
    else lose();
    return run(go);
  };
  const play = () =>
    run(async (tools) => {
      await tools.look("mac", fresh.says, 2200);
      await type(tools);
      const { ask: text, steps } = task(0);
      await step(tools, null, ["typed", "new"], {
        to: "session",
        there: {
          log: [{ time: 1, text: `> ${text}` }],
          seen: 1,
          draft: 0,
          clock: 1,
          tasks: 1,
          todo: steps,
        },
      });
      await work(tools, 1);
      await tools.pause(1200);
      lose();
      await go(tools);
      await tools.pause(2200);
      set({ signal: true });
      await go(tools);
    });
  const again = () => {
    stop();
    set(fresh);
  };
  return {
    state,
    press: () => void press(),
    turn: (on: boolean) => void turn(on),
    again,
    play: () => void play(),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  board: Box;
  session: Box;
  phone: Box;
  /** The phone goes on below the picture. */
  cut: boolean;
  /** How many rows there is room for. */
  rows: Readonly<Record<Way, number>>;
  mac: Box;
  names: readonly [Point, Point];
  /**
   * From the phone to the session. After 104 or 124 the dashes of both directions
   * lie on each other.
   */
  way: readonly [Point, Point];
  /** What connects them. */
  link: Point;
}
const wide: Layout = {
  width: 644,
  height: 300,
  board: { x: 256, y: 0, w: 388, h: 300 },
  session: { x: 268, y: 12, w: 364, h: 196 },
  phone: { x: 0, y: 0, w: 164, h: 300 },
  cut: false,
  rows: { session: 7, phone: 10 },
  mac: { x: 296, y: 228, w: 148, h: 54 },
  names: [
    [462, 252],
    [462, 271],
  ],
  way: [
    [164, 110],
    [268, 110],
  ],
  link: [196, 131],
};
const narrow: Layout = {
  width: 342,
  height: 478,
  board: { x: 0, y: 0, w: 342, h: 232 },
  session: { x: 10, y: 10, w: 322, h: 152 },
  phone: { x: 78, y: 286, w: 186, h: 192 },
  cut: true,
  rows: { session: 5, phone: 6 },
  mac: { x: 28, y: 177, w: 116, h: 42 },
  names: [
    [198, 195],
    [198, 214],
  ],
  way: [
    [171, 286],
    [171, 162],
  ],
  link: [182, 264],
};

const row = { small: true, roomy: true } as const;
/** Where the rows are, below the title of the session and the top of the phone. */
const rowsIn = (l: Layout): Readonly<Record<Way, Box>> => ({
  session: { ...l.session, y: l.session.y + 14 },
  phone: {
    ...l.phone,
    x: l.phone.x + 11,
    y: l.phone.y + 20,
    w: l.phone.w - 22,
  },
});
/** The red box around so many rows, from the first one. */
const around = (box: Box, first: number, rows: number): Box => {
  const { h, ...line } = close(lineOf(box, Math.max(first, 0)));
  return { ...line, h: h + (rows - 1 + Math.min(first, 0)) * 22 };
};
/** A row, and a green check mark if it says that the tests pass. */
function Told({
  text,
  ...rest
}: { text: string } & Omit<Parameters<typeof Row>[0], "text">) {
  const { x, y, w, h } = lineOf(rest.box, rest.line);
  return (
    <>
      <Row {...rest} {...row} text={text} />
      {text.endsWith(" 0 fail") && <Check small x={x + w - 11} y={y + h / 2} />}
    </>
  );
}

/** The rows of a step on a phone. A long one goes on in the next row. */
function wrapped(text: string, letters: number) {
  const rows = [""];
  for (const word of text.split(" ")) {
    const longer = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
    if (longer.length <= letters) rows[rows.length - 1] = longer;
    else rows.push(`\u00a0\u00a0${word}`);
  }
  return rows;
}
/** What the phone shows: the steps that it knows, and what is typed. */
function shownOn(l: Layout, { log, seen, tasks, draft, focus }: State) {
  const letters = Math.floor((rowsIn(l).phone.w - 14) / 7.2);
  const known = log
    .slice(0, seen)
    .flatMap(({ text }, step) =>
      wrapped(text, letters).map((text, i) => ({ step, i, text })),
    );
  const ask = wrapped(`> ${task(tasks).ask}`, letters);
  let left = Math.round(draft * ask.join("").length);
  const typed = ask.map((text, i) => {
    const part = text.slice(0, Math.max(left, 0));
    left -= text.length;
    return { step: seen, i, text: part };
  });
  const all = draft || focus === "typed" ? [...known, ...typed] : known;
  return all.slice(-l.rows.phone);
}

function Phone({ l, state }: { l: Layout; state: State }) {
  const { log, seen, news, signal, clock, events } = state;
  const { x, y, w, h } = l.phone;
  const [edge, r] = [7, 26];
  const { written } = effectsOf(events);
  const shape = (inset: number, round: number) => {
    const [left, right, top] = [x + inset, x + w - inset, y + inset];
    const end = l.cut ? y + h : y + h - inset;
    const corner = l.cut ? 0 : round;
    return `M${left} ${end - corner}V${top + round}a${round} ${round} 0 0 1 ${round}-${round}H${right - round}a${round} ${round} 0 0 1 ${round} ${round}V${end - corner}${l.cut ? "" : `a${round} ${round} 0 0 1-${round} ${round}H${left + round}a${round} ${round} 0 0 1-${round}-${round}`}z`;
  };
  return (
    <>
      <path className="switch" d={shape(0, r)} />
      <path className="chip" d={shape(edge, r - edge)} />
      <g className="row" data-small="">
        <text x={x + 19} y={y + 29}>
          {clockOf(clock)}
        </text>
      </g>
      {!signal && (
        <text className="aside" x={x + w - 44} y={y + 29} textAnchor="end">
          No signal
        </text>
      )}
      {[4, 6, 8, 10].map((tall, i) => (
        <rect
          key={tall}
          x={x + w - 38 + i * 5}
          y={y + 29 - tall}
          width={3.5}
          height={tall}
          rx={1}
          fill={signal ? "#fdfdfc" : "#5d5b54"}
        />
      ))}
      {!l.cut && (
        <path
          d={`M${middle(l.phone) - 24} ${y + h - 15}h48`}
          stroke="#5d5b54"
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
      {shownOn(l, state).map(({ step, i, text }, line) => (
        <Told
          key={`${step} ${i}`}
          box={rowsIn(l).phone}
          line={line}
          text={text}
          written={step === seen - 1 ? written("phone") : 1}
          // What was typed here is not new to it.
          hot={step >= news && step < seen && !log[step]!.text.startsWith(">")}
          dim={!signal && step < seen}
        />
      ))}
    </>
  );
}
/** The front of a Mac mini: two sockets, one for headphones, and its light. */
function MacMini({ box: { x, y, w, h } }: { box: Box }) {
  const low = y + h * 0.62;
  return (
    <>
      <rect className="lid" {...{ x, y }} width={w} height={h} rx={10} />
      {[0, 1].map((i) => (
        <rect
          key={i}
          className="socket"
          x={x + 18 + i * 17}
          y={low - 2}
          width={11}
          height={4}
          rx={2}
        />
      ))}
      <circle className="socket" cx={x + 58} cy={low} r={2.5} />
      <circle className="led" data-on="" cx={x + w - 18} cy={low} r={3} />
    </>
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { log, news, seen, signal, events, focus } = state;
  const { on, written } = effectsOf(events);
  const inside = rowsIn(l);
  const skip = Math.max(0, log.length - l.rows.session);
  const shown = shownOn(l, state);
  /** The rows of the phone from this step on. */
  const from = (step: number, rows = shown.filter((r) => r.step >= step)) =>
    around(inside.phone, shown.length - rows.length, rows.length);
  const { x, y, w } = l.phone;
  return (
    <>
      <Ground box={l.board} />
      <Flows
        lines={[
          { points: l.way, off: !signal, events: on("session") },
          { points: l.way.toReversed(), off: !signal, events: on("phone") },
        ]}
      />
      <text className="place" x={l.link[0]} y={l.link[1]}>
        SSH
      </text>

      <Screen box={l.session} title="Rex session" />
      {log.slice(skip).map(({ time, text }, line) => (
        <Told
          key={skip + line}
          box={inside.session}
          line={line}
          text={`${clockOf(time)}\u00a0\u00a0${text}`}
          written={skip + line === log.length - 1 ? written("session") : 1}
          hot={skip + line >= news}
        />
      ))}
      <MacMini box={l.mac} />
      {["Mac mini", "always on"].map((text, i) => (
        <text
          key={text}
          className="place"
          x={l.names[i]![0]}
          y={l.names[i]![1]}
        >
          {text}
        </text>
      ))}
      <Phone {...{ l, state }} />

      <Spots
        focus={focus}
        boxes={{
          mac: l.mac,
          typed: from(seen),
          signal: { x: x + 17, y: y + 18, w: w - 34, h: 14 },
          new: around(
            inside.session,
            news - skip,
            Math.max(log.length - news, 1),
          ),
          shown: from(news),
        }}
      />
    </>
  );
}

/** A session that goes on while the phone that shows it is away. */
export function Walk() {
  const { press, turn, ...live } = useWalk();
  return (
    <Stage<Place, State, Layout>
      label="A session on a Mac mini, and a phone that shows the same session as long as it has a signal"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button onClick={press}>Ask from the phone</Button>
      <Switch
        label="The phone has a signal"
        on={live.state.signal}
        onChange={turn}
      />
    </Stage>
  );
}
