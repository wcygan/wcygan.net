import { Button, Switch } from "~/pieces";
import { Screen } from "~/pieces/screen";
import {
  Ground,
  middle,
  Packet,
  pathOf,
  Port,
  rect,
  Row,
  Spot,
  Stage,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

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
  | "phone"
  | "session"
  /** The steps that the session did while the phone was away. */
  | "alone"
  | "signal";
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
  /** How many steps the phone knows about. */
  seen: number;
  /** The first step that the phone wasn't there for. */
  missed: number;
  /** What is typed on the phone, and hasn't been sent. */
  draft: string;
  signal: boolean;
  /** In minutes after nine. */
  clock: number;
}
/** Some steps take longer than others. */
const minutesOf = (step: string) => (/^(Edit|\$)/.test(step) ? 2 : 1);
const clockOf = (minutes: number) =>
  `${9 + Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
const words = ["no", "one", "two", "three", "four"];
const without = (steps: number) =>
  `The phone has no signal, and the session did ${steps === 1 ? "this step" : `these ${words[steps] ?? steps} steps`} without it.`;

const fresh: State = {
  lines: [],
  flights: [],
  busy: false,
  tasks: 0,
  log: [],
  todo: [],
  seen: 0,
  missed: 0,
  draft: "",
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
    time: [2, 3, 5, 7, 8][i]!,
    text,
  })),
  seen: 2,
  missed: 2,
  signal: false,
  clock: 8,
  focus: "alone",
  says: without(3),
};

function useWalk() {
  const { state, now, set, run, stop } = useServer<Place, State>(half);

  /** The session does one more thing. The phone sees it, if it is there. */
  const step = (text: string) => {
    const { log, seen, missed, signal } = now.current;
    const clock = now.current.clock + minutesOf(text);
    const next = [...log, { time: clock, text }];
    set({
      log: next,
      clock,
      seen: signal ? next.length : seen,
      missed: signal && missed === log.length ? next.length : missed,
    });
  };
  /** The session does what is left. It doesn't need the phone for that. */
  const work = async ({ look, pause }: Tools<Place>, most = Infinity) => {
    for (let i = 0; i < most && now.current.todo.length; i++) {
      const [text, ...todo] = now.current.todo;
      await pause(i ? 1500 : 700);
      set({ todo });
      step(text!);
      if (!now.current.signal)
        set({
          focus: "alone",
          says: "The session goes on. It runs on the Mac mini, not on the phone.",
        });
    }
    const { signal, log, missed, todo } = now.current;
    if (todo.length) return;
    await pause(1500);
    if (signal)
      await look(
        "session",
        "The phone only shows the session. The work is on the Mac mini.",
        0,
      );
    else if (log.length > missed)
      await look("alone", without(log.length - missed), 0);
  };
  /** Sends what was typed on the phone, if there is a signal. */
  const ask = async ({ look, send }: Tools<Place>) => {
    if (!now.current.signal) {
      await look("phone", "Without a signal, the phone can’t send it yet.", 0);
      return false;
    }
    const { draft, tasks, clock, log } = now.current;
    set({ draft: "", missed: log.length });
    await send("phone", "session", `> ${draft.split(" ")[0]} …`, { ms: 1900 });
    set({ clock: clock + 1, tasks: tasks + 1, todo: task(tasks).steps });
    step(`> ${draft}`);
    await look(
      "session",
      "The session gets to work, and the phone shows it.",
      700,
    );
    return true;
  };
  const type = async ({ look, over }: Tools<Place>) => {
    const { ask, says } = task(now.current.tasks);
    await look("phone", says, 500);
    await over(ask.length * 60, (at) =>
      set({ draft: ask.slice(0, Math.round(at * ask.length)) }),
    );
  };
  /** Brings the phone everything that it missed. */
  const catchUp = async ({ look, send }: Tools<Place>) => {
    const { log, seen } = now.current;
    const missed = log.length - seen;
    if (!missed) return;
    await send(
      "session",
      "phone",
      missed === 1 ? "1 step" : `${missed} steps`,
      {
        ms: 2000,
      },
    );
    set({ seen: log.length });
    await look(
      "phone",
      "Everything is there. The session never stopped.",
      now.current.draft || now.current.todo.length ? 2000 : 0,
    );
  };

  const press = () =>
    run(async (tools) => {
      if (!now.current.draft) await type(tools);
      if (await ask(tools)) await work(tools);
    });
  /** What happens once the signal has come or gone. */
  const go = async (tools: Tools<Place>) => {
    const { signal, clock, todo, draft } = now.current;
    if (signal) {
      set({ clock: clock + 7 });
      await tools.look("signal", "The phone connects again.", 1300);
      await catchUp(tools);
      if (draft) await ask(tools);
      if (now.current.todo.length) await work(tools);
      return;
    }
    if (!todo.length) {
      await tools.look(
        "signal",
        "The phone has no signal. The session waits on the Mac mini.",
        0,
      );
      return;
    }
    await tools.look("signal", "Then the phone loses its signal.", 1500);
    await work(tools);
  };
  const lose = () => set({ signal: false, missed: now.current.log.length });
  const turn = (signal: boolean) => {
    set({ flights: [] });
    if (signal) set({ signal });
    else lose();
    return run(go);
  };

  const play = () =>
    run(async (tools) => {
      await type(tools);
      await ask(tools);
      await work(tools, 1);
      await tools.pause(1500);
      lose();
      await go(tools);
      await tools.pause(1800);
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
  /** How many steps the session has room for, how far apart, and how small. */
  rows: number;
  step: number;
  small: boolean;
  mac: Box;
  names: readonly [Point, Point];
  phone: Box;
  /** The phone goes on below the picture. */
  cut: boolean;
  /** From the phone to the Mac mini, and from there to the session. */
  outside: readonly Point[];
  inside: readonly Point[];
  port: Box;
  /** Where it says whether there is a signal. */
  signal: Point;
  link: Box;
}
const wide: Layout = {
  width: 644,
  height: 300,
  board: { x: 252, y: 0, w: 392, h: 300 },
  session: { x: 264, y: 12, w: 368, h: 190 },
  rows: 6,
  step: 24,
  small: false,
  mac: { x: 292, y: 224, w: 148, h: 56 },
  names: [
    [458, 249],
    [458, 268],
  ],
  phone: { x: 0, y: 0, w: 160, h: 300 },
  cut: false,
  outside: [
    [160, 252],
    [366, 252],
  ],
  inside: [
    [366, 252],
    [366, 202],
  ],
  port: { x: 241, y: 241, w: 22, h: 22 },
  signal: [206, 281],
  link: { x: 176, y: 237, w: 60, h: 50 },
};
const narrow: Layout = {
  width: 342,
  height: 476,
  board: { x: 0, y: 0, w: 342, h: 232 },
  session: { x: 10, y: 10, w: 322, h: 152 },
  rows: 5,
  step: 22,
  small: true,
  mac: { x: 113, y: 178, w: 116, h: 44 },
  names: [
    [24, 205],
    [248, 205],
  ],
  phone: { x: 78, y: 284, w: 186, h: 192 },
  cut: true,
  outside: [
    [171, 284],
    [171, 200],
  ],
  inside: [
    [171, 200],
    [171, 162],
  ],
  port: { x: 160, y: 222, w: 22, h: 18 },
  signal: [222, 265],
  link: { x: 154, y: 246, w: 104, h: 30 },
};

/** The rows of a narrow screen. A long step goes on in the next row. */
function wrapped(steps: readonly Step[], letters: number) {
  return steps.flatMap(({ text }, step) => {
    const rows = [""];
    for (const word of text.split(" ")) {
      const longer = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
      if (longer.length <= letters) rows[rows.length - 1] = longer;
      else rows.push(`\u00a0\u00a0${word}`);
    }
    return rows.map((row, i) => ({ key: `${step} ${i}`, step, row }));
  });
}

function Phone({ box, cut, state }: { box: Box; cut: boolean; state: State }) {
  const { log, seen, missed, draft, signal, clock } = state;
  const { x, y, w, h } = box;
  const [edge, r] = [7, 26];
  const known = log.slice(0, seen);
  const typed = draft ? [{ time: clock, text: `> ${draft}` }] : [];
  const rows = wrapped([...known, ...typed], Math.floor((w - 34) / 7.3));
  const shape = (inset: number, round: number) => {
    const [left, right, top] = [x + inset, x + w - inset, y + inset];
    const end = cut ? y + h : y + h - inset;
    const corner = cut ? 0 : round;
    return `M${left} ${end - corner}V${top + round}a${round} ${round} 0 0 1 ${round}-${round}H${right - round}a${round} ${round} 0 0 1 ${round} ${round}V${end - corner}${cut ? "" : `a${round} ${round} 0 0 1-${round} ${round}H${left + round}a${round} ${round} 0 0 1-${round}-${round}`}z`;
  };
  return (
    <>
      <path className="switch" d={shape(0, r)} />
      <path className="chip" d={shape(edge, r - edge)} />
      <g className="row" data-small="">
        <text x={x + 22} y={y + 29}>
          {clockOf(clock)}
        </text>
      </g>
      {!signal && (
        <text className="aside" x={x + w - 46} y={y + 29} textAnchor="end">
          No signal
        </text>
      )}
      {[4, 6, 8, 10].map((tall, i) => (
        <rect
          key={tall}
          x={x + w - 40 + i * 5}
          y={y + 29 - tall}
          width={3.5}
          height={tall}
          rx={1}
          fill={signal ? "#fdfdfc" : "#5d5b54"}
        />
      ))}
      {!cut && (
        <path
          d={`M${middle(box) - 24} ${y + h - 15}h48`}
          stroke="#5d5b54"
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
      {rows.slice(-7).map(({ key, step, row }, line) => (
        <Row
          key={key}
          box={{ x: x + 9, y: y + 20, w: w - 18, h }}
          line={line}
          text={row}
          hot={step >= missed && step < seen}
          dim={!signal && step < seen}
          small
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
  const { log, missed, signal, flights, focus } = state;
  const { session, step, small } = l;
  const way = [...l.outside, ...l.inside];
  const trips = flights.map(({ from, to, text, at }) => ({
    key: `${from} ${to}`,
    points: from === "phone" ? way : way.toReversed(),
    text,
    at,
  }));
  const skip = Math.max(0, log.length - l.rows);
  const inside = { ...session, y: session.y + 14 };
  const first = Math.max(missed - skip, 0);
  const edge = small ? 7 : 9;
  const spots: Record<Place, Box> = {
    phone: l.phone,
    session,
    alone: {
      x: session.x + edge,
      y: inside.y + 26 + first * step,
      w: session.w - 2 * edge,
      h: Math.max(log.length - skip - first, 1) * step - 9,
    },
    signal: l.link,
  };
  return (
    <>
      <Ground box={l.board} />
      <path className="cable" d={pathOf(l.inside)} />
      <path
        className="cable"
        d={pathOf(l.outside)}
        strokeDasharray={signal ? undefined : "5 7"}
        opacity={signal ? 1 : 0.55}
      />
      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      <Port box={l.port} />
      <text
        className="place"
        x={l.signal[0]}
        y={l.signal[1]}
        textAnchor="middle"
      >
        {signal ? "connected" : "no signal"}
      </text>

      <Screen box={session} title="Rex session" />
      {log.slice(skip).map(({ time, text }, line) => (
        <Row
          key={skip + line}
          box={inside}
          line={(line * step) / (small ? 18 : 21)}
          text={`${clockOf(time)}  ${text}`}
          hot={skip + line >= missed}
          small={small}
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
      <Phone box={l.phone} cut={l.cut} state={state} />

      <Spot box={focus && spots[focus]} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} w={74} />
      ))}
    </>
  );
}

/** A session that goes on while the phone that shows it is away. */
export function Walk() {
  const { press, turn, ...live } = useWalk();
  const { busy, signal } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A session on a Mac mini, and a phone that shows the same session as long as it has a signal"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy} onClick={press}>
        Ask from the phone
      </Button>
      <Switch label="The phone has a signal" on={signal} onChange={turn} />
    </Stage>
  );
}
