import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

/**
 * Systems that a reader can use: often a session, and below it the tables, logs
 * and services that it changes. A post brings its own data, places and steps.
 * What it does runs slowly, one step at a time, and a red box shows where to
 * look. Memory, drives and boards are only for posts about memory and disk.
 */

/** Something on its way from one place to another. */
export interface Flight<Place> {
  from: Place;
  to: Place;
  text: string;
  /** How far it is, from 0 to 1. */
  at: number;
  /** Blue, for a second kind of thing that travels. */
  second?: boolean;
}
export interface Live<Place> {
  lines: readonly string[];
  flights: readonly Flight<Place>[];
  busy: boolean;
  /** Where the red box is. */
  focus: Place | null;
  says: string;
}
export interface Tools<Place> {
  /** For a reader who wants less movement, every step is there at once. */
  calm: boolean;
  type: (text: string, start?: string) => Promise<void>;
  print: (...lines: string[]) => void;
  /** Moves something, with the red box where it will arrive. */
  send: (
    from: Place,
    to: Place,
    text: string,
    how?: {
      ms?: number;
      /** Where to look instead. With `null`, the box stays where it is. */
      focus?: Place | null;
      second?: boolean;
      /** Only a part of the way. It waits there until it is sent on. */
      part?: readonly [start: number, end: number];
    },
  ) => Promise<void>;
  pause: (ms: number) => Promise<void>;
  /** Changes something little by little, while `at` goes from 0 to 1. */
  over: (ms: number, draw: (at: number) => void) => Promise<void>;
  /** Moves the red box, says why, and leaves time to read it. */
  look: (focus: Place, says: string, ms?: number) => Promise<void>;
}

export const prompt = "mysql> ";
export const more = "    -> ";

export const isCalm = () =>
  typeof matchMedia !== "function" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs one piece of work at a time. A new one stops whatever came before. Time
 * stands still for it while something else is done `aside`.
 */
export function useServer<Place extends string, State extends Live<Place>>(
  first: State,
) {
  const [state, show] = useState(first);
  const now = useRef(state);
  const turn = useRef(0);
  const held = useRef(false);
  const set = (change: Partial<State>) => {
    now.current = { ...now.current, ...change };
    show(now.current);
  };
  const live = (change: Partial<Live<Place>>) => set(change as Partial<State>);

  const start = async (
    work: (tools: Tools<Place>) => Promise<void>,
    aside: boolean,
  ) => {
    if (!aside) turn.current += 1;
    held.current = aside;
    const mine = turn.current;
    const calm = isCalm();
    const frames = (ms: number, draw: (at: number) => void) =>
      new Promise<void>((done) => {
        if (mine !== turn.current) return;
        if (calm) return done();
        let last: number | undefined;
        let spent = 0;
        const frame = (time: number) => {
          // It never finishes, so nothing after it happens either.
          if (mine !== turn.current) return;
          // A page that was hidden for a while goes on where it was.
          if (last !== undefined && (aside || !held.current))
            spent += Math.min(time - last, 100);
          last = time;
          const at = ms ? Math.min(spent / ms, 1) : 1;
          draw(at);
          if (at < 1) requestAnimationFrame(frame);
          else done();
        };
        requestAnimationFrame(frame);
      });
    const line = (text: string) =>
      live({ lines: [...now.current.lines.slice(0, -1), text] });
    if (!aside) live({ busy: true });
    await work({
      calm,
      type: async (text, start = prompt) => {
        await frames(text.length * 45, (at) =>
          line(start + text.slice(0, Math.round(at * text.length))),
        );
        line(start + text);
      },
      print: (...lines) => live({ lines: [...now.current.lines, ...lines] }),
      send: async (
        from,
        to,
        text,
        { ms = 2000, focus = to, second = false, part = [0, 1] } = {},
      ) => {
        const others = () =>
          now.current.flights.filter((f) => f.from !== from || f.to !== to);
        const [first, end] = part;
        if (focus) live({ focus });
        await frames(ms, (at) => {
          const flight = { from, to, text, second };
          live({
            flights: [
              ...others(),
              { ...flight, at: first + (end - first) * at },
            ],
          });
        });
        if (end === 1) live({ flights: others() });
      },
      pause: (ms) => frames(ms, () => {}),
      over: async (ms, draw) => {
        await frames(ms, draw);
        draw(1);
      },
      look: (focus, says, ms = 1800) => {
        live({ focus, says });
        return frames(ms, () => {});
      },
    });
    if (aside) held.current = false;
    else live({ busy: false });
  };
  type Work = Parameters<typeof start>[0];
  const run = (work: Work) => start(work, false);
  const aside = (work: Work) => start(work, true);
  const stop = () => {
    turn.current += 1;
    held.current = false;
  };
  /** Goes on after a while, unless something else began. */
  const later = (ms: number, then: () => void) => {
    const mine = turn.current;
    setTimeout(() => {
      if (mine === turn.current) then();
    }, ms);
  };
  return { state, now, set, run, aside, stop, later };
}

/** Plays once, from the start, as the reader gets to it. */
export function usePlayOnce(
  figure: RefObject<HTMLElement | null>,
  { again, play, stop }: Record<"again" | "play" | "stop", () => void>,
) {
  useEffect(() => {
    const here = figure.current;
    if (!here || isCalm() || typeof IntersectionObserver !== "function") return;
    // Someone who is looking at it already shouldn't see it jump back.
    if (here.getBoundingClientRect().top < innerHeight * 0.55) return;
    again();
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        play();
      },
      { rootMargin: "0px 0px -45% 0px" },
    );
    watch.observe(here);
    return () => {
      watch.disconnect();
      stop();
    };
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Says when at least half of the picture is on the screen, and when it isn't. */
function useSight(
  figure: RefObject<HTMLElement | null>,
  onSight?: (seen: boolean) => void,
) {
  const tell = useRef(onSight);
  useEffect(() => {
    tell.current = onSight;
  });
  useEffect(() => {
    const here = figure.current;
    if (!here || !tell.current || isCalm()) return;
    if (typeof IntersectionObserver !== "function") return;
    const watch = new IntersectionObserver(
      (entries) => tell.current?.(entries.at(-1)!.intersectionRatio >= 0.5),
      { threshold: 0.5 },
    );
    watch.observe(here);
    return () => watch.disconnect();
  }, [figure]);
}

/** What a picture that works gives to its `Stage`. */
export interface Playing<Place, State extends Live<Place>> {
  state: State;
  /** Goes back to the start. */
  again: () => void;
  /** Shows what happens, once. */
  play: () => void;
  stop: () => void;
}
/**
 * Everything around a picture that works: the session, if it has one, the
 * drawing for a wide page and for a phone, one sentence, and the controls.
 * The red box is around the session when the focus is on "sql".
 */
export function Stage<
  Place extends string,
  State extends Live<Place>,
  Layout extends { width: number; height: number },
>({
  label,
  live: { state, again, play, stop },
  layouts,
  rows,
  above,
  onSight,
  draw,
  children,
}: {
  /** What the picture shows, for someone who can't see it. */
  label: string;
  live: Playing<Place, State>;
  layouts: Readonly<Record<"wide" | "narrow", Layout>>;
  /** How many lines the session has room for. Without it, there is none. */
  rows?: number;
  /** Something else above the drawing, such as the sessions of two people. */
  above?: ReactNode;
  /**
   * Whether the reader sees it, for a picture that is never quite still. It
   * isn't called for a reader who wants less movement.
   */
  onSight?: (seen: boolean) => void;
  draw: (layout: Layout) => ReactNode;
  children?: ReactNode;
}) {
  const figure = useRef<HTMLElement>(null);
  usePlayOnce(figure, { again, play, stop });
  useSight(figure, onSight);
  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-server"
      aria-label={label}
    >
      {above}
      {rows && (
        <Session
          lines={state.lines}
          rows={rows}
          focus={state.focus === "sql"}
        />
      )}
      {(["wide", "narrow"] as const).map((size) => {
        const { width, height } = layouts[size];
        return (
          <svg
            key={size}
            className={`pieces-drawing pieces-${size}`}
            viewBox={`0 0 ${width} ${height}`}
            {...{ width, height }}
            aria-hidden="true"
          >
            {draw(layouts[size])}
          </svg>
        );
      })}
      <p className="pieces-now" aria-live="polite">
        {state.says}
      </p>
      {children && <div className="pieces-controls">{children}</div>}
    </figure>
  );
}

/** The prompts of mysql, psql, Trino, Python and a shell, and their next lines. */
const isTyped = /^( *->|>>>|[\w:]+>|\w+[=-]#|\$)/;
/** What was typed, and what the database answered. */
export function Session({
  name,
  lines,
  rows,
  focus,
  on = true,
}: {
  /** Whose it is. It takes the room of a line. */
  name?: string;
  lines: readonly string[];
  /** How many lines there is room for. */
  rows: number;
  focus: boolean;
  on?: boolean;
}) {
  return (
    <div
      className="pieces-session"
      style={{ height: (rows + (name ? 1 : 0)) * 20 + 32 }}
      data-focus={focus || undefined}
      aria-hidden="true"
    >
      {name && <b>{name}</b>}
      {lines.slice(-rows).map((line, i, all) => (
        <div
          key={lines.length - all.length + i}
          data-answer={!isTyped.test(line) || undefined}
        >
          {line}
          {i === all.length - 1 && on && <i />}
        </div>
      ))}
    </div>
  );
}

export type Point = readonly [x: number, y: number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Hardware {
  width: number;
  height: number;
  ram: Box;
  cpu: Box;
  ssd: Box;
  controller: Box;
}

export const middle = ({ x, w }: Box) => x + w / 2;
export const centerOf = ({ x, y, w, h }: Box): Point => [x + w / 2, y + h / 2];
export const rect = ({ x, y, w, h }: Box) => ({ x, y, width: w, height: h });
const ease = (t: number) => t * t * (3 - 2 * t);

/** From a place to the processor. The session is above the board. */
function wayTo(cpu: Box, box: Box | null): Point[] {
  const center: Point = [middle(cpu), cpu.y + cpu.h / 2];
  if (!box) return [[center[0], 0], center];
  const above = box.y < cpu.y;
  const turn = above ? cpu.y - 10 : cpu.y + cpu.h + 10;
  const lane = center[0] + (middle(box) < center[0] ? -14 : 14);
  return [
    [middle(box), above ? box.y + box.h : box.y],
    [middle(box), turn],
    [lane, turn],
    [lane, center[1]],
  ];
}
/** The place on a way that is as far as `at`, from 0 to 1. */
export function along(points: readonly Point[], at: number): Point {
  const lengths = points
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]));
  let left = at * lengths.reduce((a, b) => a + b, 0);
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const part = left / length;
      return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    }
    left -= length;
  }
  return points.at(-1)!;
}
export const pathOf = (points: readonly Point[]) =>
  `M${points.map((p) => p.join(" ")).join("L")}`;

/** A chip on a board, with room for a name and a few rows. */
export function Chip({
  box,
  name,
  inset = 12,
}: {
  box: Box;
  name?: string;
  inset?: number;
}) {
  const legs = Math.floor((box.w - 16) / 12);
  const first = box.x + (box.w - (legs - 1) * 12) / 2;
  return (
    <g>
      {Array.from({ length: legs }, (_, i) => (
        <path
          key={i}
          className="leg"
          d={`M${first + i * 12} ${box.y - 3}v${box.h + 6}`}
        />
      ))}
      <rect className="chip" {...rect(box)} rx={3} />
      <path className="shine" d={`M${box.x + 3} ${box.y + 1}h${box.w - 6}`} />
      <circle className="dot" cx={box.x + box.w - 9} cy={box.y + 9} r={2.5} />
      {name && (
        <text className="name" x={box.x + inset} y={box.y + 18}>
          {name}
        </text>
      )}
    </g>
  );
}

/** From one roomy line to the next. */
const apart = 22;
/** One line on a chip. What matters now is hot, and what is done with is dim. */
export function Row({
  box,
  line,
  text,
  hot = false,
  dim = false,
  small = false,
  roomy = false,
  second = false,
}: {
  box: Box;
  line: number;
  text: string;
  hot?: boolean;
  dim?: boolean;
  /** For a narrow chip. */
  small?: boolean;
  /** With space for a red box around one line. See `lineOf`. */
  roomy?: boolean;
  /** Hot, for the second kind of thing. It is blue. */
  second?: boolean;
}) {
  const [edge, step] = small ? [3, 18] : [6, 21];
  const y = box.y + 24 + line * (roomy ? apart : step);
  return (
    <g
      className="row"
      data-hot={hot || undefined}
      data-dim={dim || undefined}
      data-small={small || undefined}
      data-second={second || undefined}
    >
      <rect
        x={box.x + edge}
        y={y}
        width={box.w - 2 * edge}
        height={step - 2}
        rx={2}
      />
      <text x={box.x + (small ? 8 : 12)} y={y + (small ? 12 : 14)}>
        {text}
      </text>
    </g>
  );
}

/** One page or one block of data, on a chip. */
export function Tile({
  box,
  read = false,
  second = false,
  plain = false,
  large = false,
  children,
}: {
  box: Box;
  /** Orange, because something reads it now or has read it. */
  read?: boolean;
  /** Blue, for the second kind of thing. */
  second?: boolean;
  /** Nothing is written on it, so it is lighter, to be seen. */
  plain?: boolean;
  /** For the cells of a table. */
  large?: boolean;
  children?: string;
}) {
  return (
    <g
      className="tile"
      data-read={read || second || undefined}
      data-second={second || undefined}
      data-plain={plain || undefined}
      data-large={large || undefined}
    >
      <rect {...rect(box)} rx={2} />
      {children && (
        <text x={middle(box)} y={box.y + box.h / 2 + (large ? 5 : 4)}>
          {children}
        </text>
      )}
    </g>
  );
}

/** The ground of one machine or one service, with its name. */
export function Ground({
  box,
  name,
  note,
}: {
  box: Box;
  name?: string;
  note?: string;
}) {
  const y = box.y + 21;
  return (
    <>
      <rect className="board" {...rect(box)} rx={14} />
      {name && (
        <text className="place" x={box.x + 12} y={y}>
          {name}
        </text>
      )}
      {note && (
        <text
          className="place"
          x={box.x + box.w - 12}
          y={y}
          textAnchor="end"
          data-note
        >
          {note}
        </text>
      )}
    </>
  );
}
/** A table, a log or some code: a dark sheet, with its name and a few rows. */
export function Table({
  box,
  name,
  note,
  inset = 8,
}: {
  box: Box;
  name?: string;
  note?: string;
  inset?: number;
}) {
  const y = box.y + 18;
  return (
    <>
      <rect className="chip" {...rect(box)} rx={6} />
      {name && (
        <text className="name" x={box.x + inset} y={y}>
          {name}
        </text>
      )}
      {note && (
        <text className="name" x={box.x + box.w - inset} y={y} textAnchor="end">
          {note}
        </text>
      )}
    </>
  );
}
/** Where a small and roomy line is. */
export const lineOf = (box: Box, line: number): Box => ({
  x: box.x + 3,
  y: box.y + 24 + line * apart,
  w: box.w - 6,
  h: 16,
});
/** Where entry `n` of a log is, when `last` is the one at the bottom. */
export const entryOf = (box: Box, rows: number, last: number, n: number) =>
  lineOf(box, n - last + rows - 1);
/** The red box around a line of text, close enough to miss the next one. */
export const close = ({ x, y, w, h }: Box): Box => ({
  x: x + 3,
  y: y + 3,
  w: w - 6,
  h: h - 6,
});
/** Follows a number, so that what depends on it moves there and doesn't jump. */
export function useSlide(to: number, ms = 350) {
  const [at, move] = useState(to);
  const here = useRef(to);
  useEffect(() => {
    const from = here.current;
    if (from === to || isCalm()) return;
    let began: number | undefined;
    let next = requestAnimationFrame(function step(time) {
      began ??= time;
      const part = Math.min((time - began) / ms, 1);
      here.current = from + (to - from) * ease(part);
      move(here.current);
      if (part < 1) next = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(next);
  }, [to, ms]);
  return isCalm() ? to : at;
}
/** A list that only grows. It shows its last entries, the newest at the bottom. */
export function Log({
  box,
  name,
  note,
  rows,
  last,
  textOf,
  hot,
  dim = () => false,
}: {
  box: Box;
  name: string;
  note?: string;
  /** How many entries it has room for. */
  rows: number;
  /** The number of its newest entry. The others move up to make room for it. */
  last: number;
  textOf: (n: number) => string;
  hot: (n: number) => boolean;
  dim?: (n: number) => boolean;
}) {
  const at = useSlide(last);
  return (
    <>
      <Table {...{ box, name, note }} />
      {Array.from({ length: rows + 1 }, (_, i) => Math.ceil(at) - i).map(
        (n) => {
          const line = n - at + rows - 1;
          // The oldest one is gone before it reaches the name.
          const seen = Math.min(1 + 3 * line, rows - line, 1);
          return (
            n > 0 &&
            seen > 0 && (
              <g key={n} opacity={seen}>
                <Row
                  {...{ box, line }}
                  text={textOf(n)}
                  hot={hot(n)}
                  dim={dim(n)}
                  small
                  roomy
                />
              </g>
            )
          );
        },
      )}
    </>
  );
}
/** The way from one thing to the next. Its arrow ends at the border. */
export function Wire({ points }: { points: readonly Point[] }) {
  const [[ax, ay], [x, y]] = [points.at(-2)!, points.at(-1)!];
  const [dx, dy] = [Math.sign(x - ax), Math.sign(y - ay)];
  const side = (to: number) =>
    `${x - 6 * dx - to * dy} ${y - 6 * dy - to * dx}`;
  return (
    <path
      className="wire"
      d={`${pathOf(points)}M${side(4.5)}L${x} ${y}L${side(-4.5)}`}
    />
  );
}
/** What was sent from one place to another, in any direction. */
export function Arrow({
  points: [[ax, ay], [x, y]],
  second,
}: {
  points: readonly [Point, Point];
  /** Blue, for the second kind of thing. */
  second?: boolean;
}) {
  const turn = (Math.atan2(y - ay, x - ax) * 180) / Math.PI;
  return (
    <path
      className="lit"
      data-second={second || undefined}
      transform={`translate(${x} ${y}) rotate(${turn})`}
      d={`M${-Math.hypot(x - ax, y - ay)} 0H0M-6 -5L0 0L-6 5`}
    />
  );
}
/** Where a cable goes into a machine. */
export function Port({ box }: { box: Box }) {
  return <rect className="port" {...rect(box)} rx={2} />;
}
/** What a machine is, and how far it is, in the middle of `x`. */
export function Count({
  x,
  y,
  name,
  total,
}: {
  x: number;
  /** The line that the name stands on. The total is 21 below it. */
  y: number;
  name: string;
  total: string;
}) {
  return (
    <g className="count">
      <text {...{ x, y }}>{name}</text>
      <text className="total" x={x} y={y + 21}>
        {total}
      </text>
    </g>
  );
}

/** A memory module, with its contacts along the bottom. */
export function Memory({ box }: { box: Box }) {
  const contacts = Math.floor((box.w - 28) / 8);
  return (
    <>
      <rect className="ram" {...rect(box)} rx={4} />
      {Array.from({ length: contacts }, (_, i) =>
        Math.abs(i - contacts * 0.54) < 1.2 ? null : (
          <rect
            key={i}
            className="gold"
            x={box.x + 16 + i * 8}
            y={box.y + box.h - 13}
            width={5}
            height={13}
          />
        ),
      )}
      {[box.x, box.x + box.w].map((x) => (
        <circle
          key={x}
          className="hole"
          cx={x}
          cy={box.y + Math.min(56, box.h / 2)}
          r={6}
        />
      ))}
    </>
  );
}
/** The processor, and the program it runs. */
export function Processor({
  box,
  name,
  hot = false,
}: {
  box: Box;
  name: string;
  /** It works now, or it was the one that did the work. */
  hot?: boolean;
}) {
  return (
    <>
      <rect
        className="socket"
        x={box.x - 6}
        y={box.y - 6}
        width={box.w + 12}
        height={box.h + 12}
        rx={4}
      />
      <rect className="lid" data-hot={hot || undefined} {...rect(box)} rx={6} />
      <text className="etched" x={middle(box)} y={box.y + box.h / 2 + 5}>
        {name}
      </text>
    </>
  );
}
/** A drive, with its contacts at the left and its screw at the right. */
export function Drive({
  box,
  upright = false,
}: {
  box: Box;
  /** A narrow one stands up, with its contacts at the bottom. */
  upright?: boolean;
}) {
  if (upright)
    return (
      <>
        <rect className="ssd" {...rect(box)} rx={4} />
        {Array.from({ length: Math.floor((box.w - 20) / 8) }, (_, i) => (
          <rect
            key={i}
            className="gold"
            x={box.x + 12 + i * 8}
            y={box.y + box.h - 9}
            width={5}
            height={9}
          />
        ))}
      </>
    );
  const pins = Math.floor((box.h - 28) / 8);
  return (
    <>
      <rect className="ssd" {...rect(box)} rx={4} />
      {Array.from({ length: pins }, (_, i) =>
        i === pins - 4 ? null : (
          <rect
            key={i}
            className="gold"
            x={box.x}
            y={box.y + 14 + i * 8}
            width={13}
            height={5}
          />
        ),
      )}
      {[["ring", 11] as const, ["hole", 7] as const].map(([name, r]) => (
        <circle
          key={name}
          className={name}
          cx={box.x + box.w}
          cy={box.y + box.h / 2}
          r={r}
        />
      ))}
    </>
  );
}
/** The traces from a chip to the processor. */
function Traces({ points }: { points: readonly Point[] }) {
  return [-6, 0, 6].map((off) => (
    <path
      key={off}
      className="trace"
      d={pathOf(
        points.map(([x, y], i) => [
          x + off,
          i === 1 || i === 2 ? y + off / 2 : y,
        ]),
      )}
    />
  ));
}
type Trip = Omit<Flight<never>, "from" | "to"> & { points: readonly Point[] };
/** The way that something has come. */
export function Trail({ points, at, second }: Omit<Trip, "text">) {
  return (
    <path
      className="lit"
      data-second={second || undefined}
      d={pathOf(points)}
      pathLength={1}
      strokeDasharray="1 1"
      strokeDashoffset={1 - ease(at)}
    />
  );
}
/** Where something is after a part of its way, from 0 to 1. */
export const placeOn = along;
/** Something on its way. */
export function Packet({
  points,
  at,
  text,
  second,
  w = 72,
}: Trip & { w?: number }) {
  const [x, y] = along(points, ease(at));
  return (
    <g
      className="flight"
      data-second={second || undefined}
      transform={`translate(${x} ${y})`}
    >
      <rect x={-w / 2} y={-11} width={w} height={22} rx={3} />
      <text y={4}>{text}</text>
    </g>
  );
}
/** The red box, around the place to look at. */
export function Spot({ box }: { box: Box | null }) {
  return (
    box &&
    ["halo", "focus"].map((name) => (
      <rect
        key={name}
        className={name}
        rx={6}
        style={{
          x: box.x - 5,
          y: box.y - 5,
          width: box.w + 10,
          height: box.h + 10,
        }}
      />
    ))
  );
}

/** The board, with its parts. A post draws the chips on them. */
export function Board<Place extends string>({
  hardware,
  boxOf,
  wired,
  flights,
  focus,
  on = true,
  className,
  memory,
  drive,
  children,
}: {
  hardware: Hardware;
  /** Where a place is. The session has none, because it is not on the board. */
  boxOf: (place: Place) => Box | null;
  /** The chips with a way to the processor. */
  wired: readonly Place[];
  flights: readonly Flight<Place>[];
  focus: Place | null;
  /** Whether it has power. */
  on?: boolean;
  className: string;
  memory: ReactNode;
  drive: ReactNode;
  children?: ReactNode;
}) {
  const { width, height, ram, cpu, ssd, controller } = hardware;
  const trips = flights.map(({ from, to, ...rest }) => {
    const [start, end] = [boxOf(from), boxOf(to)];
    return {
      ...rest,
      key: `${from} ${to}`,
      inside: start && end,
      points: [...wayTo(cpu, start), ...wayTo(cpu, end).reverse()],
    };
  });
  return (
    <svg
      className={`pieces-drawing ${className}`}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
    >
      <rect className="board" width={width} height={height} rx={14} />
      {wired.map((place) => (
        <Traces key={place} points={wayTo(cpu, boxOf(place))} />
      ))}
      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}

      <g className="powered">
        <Memory box={ram} />
        {memory}
        <Processor box={cpu} name="mysqld" />
      </g>

      <Drive box={ssd} />
      <rect className="lid" {...rect(controller)} rx={3} />
      <text
        className="etched"
        x={middle(controller)}
        y={controller.y + controller.h / 2 + 4}
      >
        controller
      </text>
      <circle
        className="led"
        data-on={(on && !trips.length) || undefined}
        data-busy={trips.some(({ inside }) => inside) || undefined}
        cx={controller.x + 10}
        cy={controller.y + Math.min(10, controller.h / 5)}
        r={3}
      />
      {drive}
      {children}

      <Spot box={focus && boxOf(focus)} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} />
      ))}
    </svg>
  );
}
