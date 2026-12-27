import { cylinderOf } from "./nodes";
import {
  along,
  lengthOf,
  Part,
  pathOf,
  Wire,
  type Box,
  type Live,
  type Point,
  type Tools,
  type Toward,
} from "./server";

/**
 * Services by what they are for. Each kind has its own shape, icon and color, so
 * a reader can tell the database from the queue before reading a name. `Wire`
 * joins them from border to border, and `curveOf` makes its way smooth where one
 * service feeds several.
 */
export type Kind =
  | "database"
  | "queue"
  | "lake"
  | "cache"
  | "search"
  | "model"
  | "service";
/** What a program between two services does with each event. */
export type Work = "app" | "plug" | "gear" | "fork";

/** What stands beside the name, in a square of 16. */
const icons: Readonly<Record<Kind | Work, string>> = {
  // A cylinder with two layers.
  database:
    "M2.5 4c0-1.4 2.5-2.5 5.5-2.5s5.5 1.1 5.5 2.5S11 6.5 8 6.5 2.5 5.4 2.5 4v8c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V4M2.5 8c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5",
  // Entries in a row.
  queue: "M1.5 4h13v8h-13zM5.8 4v8M10.2 4v8",
  // Water.
  lake: "M1.5 4.5q1.63-2.4 3.25 0t3.25 0 3.25 0 3.25 0M1.5 8.5q1.63-2.4 3.25 0t3.25 0 3.25 0 3.25 0M1.5 12.5q1.63-2.4 3.25 0t3.25 0 3.25 0 3.25 0",
  // Lightning, because it is fast.
  cache: "M9 1.5L3.5 9h4l-.9 5.5L12.5 7h-4z",
  // A magnifying glass.
  search: "M11.3 7a4.3 4.3 0 1 1-8.6 0 4.3 4.3 0 0 1 8.6 0zM10.2 10.2L14 14",
  // Layers joined by their weights.
  model: "M2 4L8 2 14 8 8 14 2 12V4L8 8 2 12M8 2V14M8 8H14",
  // Code, because someone wrote it.
  service: "M5 4.5L1.5 8 5 11.5M11 4.5L14.5 8 11 11.5M9.3 2.5L6.7 13.5",
  // An application window with a title bar.
  app: "M1.5 2.5h13v11h-13zM1.5 6h13M4 4.25h.2M6.4 4.25h.2M4.5 9h7M4.5 11h4",
  // It only passes them on.
  plug: "M5.5 1.5V5M10.5 1.5V5M3 5h10v2.5a5 5 0 0 1-10 0zM8 12.5V15",
  // It does something with them.
  gear: "M12.4 8a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 0 1 8.8 0zM9.6 8a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM8 1.3v2.3M8 12.4v2.3M1.3 8h2.3M12.4 8h2.3M3.26 3.26l1.63 1.63M11.11 11.11l1.63 1.63M3.26 12.74l1.63-1.63M11.11 4.89l1.63-1.63",
  // It chooses where they go.
  fork: "M1.5 8h13M6 8c3 0 2.4-5 6-5h2.5M6 8c3 0 2.4 5 6 5h2.5",
};
/** How far the lid of a database and the ends of a queue are round. */
const [wideLid, end] = [10, 7];
/** The lid of a small one. */
const smallLid = 6;
/** How high the waves on a lake are, and how deep its water. */
const [wave, water] = [3, 8];

/** Where things leave a queue: the middle of its open end. */
export const mouthOf = ({ x, y, w, h }: Box): Point => [x + w - end, y + h / 2];

/** The outline, and what makes it different: a lid, an open end, or water. */
function shapeOf(kind: Kind, box: Box, small = false): readonly string[] {
  const { x, y, w, h } = box;
  if (kind === "database") {
    const lid = small ? smallLid : wideLid;
    const half = `a${w / 2} ${lid} 0 0 1`;
    return [
      cylinderOf(box, lid)[0],
      `M${x} ${y + lid}${half} ${w} 0${half} ${-w} 0z`,
    ];
  }
  // The same, but on its side, so what goes in on the left comes out on the right.
  if (kind === "queue") {
    const round = `a${end} ${h / 2} 0 0`;
    return [
      `M${x + end} ${y}h${w - 2 * end}${round} 1 0 ${h}h${2 * end - w}${round} 1 0 ${-h}z`,
      `M${x + w - end} ${y}${round} 1 0 ${h}${round} 1 0 ${-h}z`,
    ];
  }
  if (kind === "model") {
    // Clip the corners so each edge can receive a message.
    return [
      `M${x + 10} ${y}h${w - 20}l10 10v${h - 20}l-10 10h${20 - w}l-10 -10v${20 - h}z`,
    ];
  }
  const r = 14;
  const round = `a${r} ${r} 0 0 1`;
  const bottom = `${round} ${-r} ${r}h${2 * r - w}${round} ${-r} ${-r}`;
  if (kind === "lake") {
    const halves = 2 * Math.round(w / 48);
    const half = w / halves;
    const [there, back] = [1, -1].map(
      (way) =>
        `q${(way * half) / 2} ${-2 * way * wave} ${way * half} 0${`t${way * half} 0`.repeat(halves - 1)}`,
    );
    const start = `M${x} ${y + wave}${there}v`;
    return [`${start}${h - wave - r}${bottom}z`, `${start}${water}${back}z`];
  }
  return [
    `M${x + r} ${y}h${w - 2 * r}${round} ${r} ${r}v${h - 2 * r}${bottom}v${2 * r - h}${round} ${r} ${-r}z`,
  ];
}

/** One service, with its icon and its name at the top. The rest is for what it has. */
export function System({
  kind,
  name,
  note,
  box,
  down = false,
  lit = 0,
  small = false,
}: {
  kind: Kind;
  name: string;
  /** How it is now, at the right of its name. */
  note?: string;
  box: Box;
  /** It doesn't run now, so its outline is dashed. */
  down?: boolean;
  /** How much something that goes in or out lights the lid, the open end or the water, from 0 to 1. */
  lit?: number;
  /** One of many. It has no room for an icon, so its name is in the middle. */
  small?: boolean;
}) {
  const [body, opening] = shapeOf(kind, box, small);
  const x = box.x + (kind === "queue" ? 14 : 11);
  const line =
    box.y +
    (kind === "database"
      ? small
        ? 2 * smallLid + 14
        : 2 * wideLid + 16
      : kind === "lake"
        ? wave + water + 19
        : 21);
  return (
    <g
      className="system"
      data-kind={kind}
      data-down={down || undefined}
      data-small={small || undefined}
    >
      <path className="body" d={body} />
      {opening && <path className="opening" d={opening} />}
      {lit > 0 && <path className="light" d={opening} opacity={lit} />}
      {!small && (
        <path
          className="icon"
          d={icons[kind]}
          transform={`translate(${x} ${line - 12.5})`}
        />
      )}
      <text
        {...(small
          ? { x: box.x + box.w / 2, textAnchor: "middle" }
          : { x: x + 22 })}
        y={line}
      >
        {name}
      </text>
      {note && (
        <text x={box.x + box.w - 12} y={line} textAnchor="end" data-note>
          {note}
        </text>
      )}
    </g>
  );
}

const turns = { right: 0, down: 90, left: 180, up: 270 } as const;
const opposite = {
  right: "left",
  left: "right",
  down: "up",
  up: "down",
} as const;
/** A program between two services. Its name is above it. */
export function Connector({
  name,
  work = "plug",
  box,
  label = "above",
  down = false,
  toward = "right",
  back = false,
  full: [from, to] = [0, 0],
}: {
  name: string;
  work?: Work;
  box: Box;
  /** Another place for the name, where no line goes. */
  label?: "above" | "right" | "below";
  /** It doesn't run now, so its outline is dashed. */
  down?: boolean;
  /** Where events go after it. It fills and empties in this direction. */
  toward?: Toward;
  /** What it has now goes the other way, such as an answer. */
  back?: boolean;
  /**
   * Which part of it an event fills, from the side where it comes in, at 0, to
   * the side where it goes out, at 1.
   */
  full?: readonly [from: number, to: number];
}) {
  const [x, y] = [box.x + box.w / 2, box.y + box.h / 2];
  const [point, half] = [11, box.h / 2];
  const inside = (
    <>
      <path
        className="body"
        d={`M${box.x} ${y}l${point} ${-half}h${box.w - 2 * point}l${point} ${half}l${-point} ${half}h${2 * point - box.w}z`}
      />
      <path
        className="icon"
        d={icons[work]}
        // A fork parts in the same direction as its lines. A plug is upright.
        transform={`translate(${x} ${y}) rotate(${work === "fork" ? turns[toward] : 0}) scale(1.2) translate(-8 -8)`}
      />
    </>
  );
  return (
    <g className="system" data-kind="connector" data-down={down || undefined}>
      {inside}
      {to > from && (
        <Part {...{ from, to }} toward={back ? opposite[toward] : toward}>
          <g className="full">{inside}</g>
        </Part>
      )}
      <text
        {...(label === "right"
          ? { x: box.x + box.w + 9, y: y + 4.5 }
          : {
              x,
              y: label === "above" ? box.y - 10 : box.y + box.h + 18,
              textAnchor: "middle",
            })}
      >
        {name}
      </text>
    </g>
  );
}

/** Until it has gone this part of the time, it gets faster. */
const slow = 0.35;
/** It leaves slowly, and is at its full speed when it arrives. */
export function wayOf(at: number) {
  const speed = 1 / (1 - slow / 2);
  return at < slow
    ? (speed * at * at) / (2 * slow)
    : speed * (Math.min(at, 1) - slow / 2);
}

/** The size of an event, the length of its tail, and in how many steps that fades. */
const [size, tail, steps] = [5.25, 44, 9];

/** An event on its way: a bead, and the part of the line that it lights behind it. */
function Event({
  way,
  at,
  second,
  bare,
}: {
  way: readonly Point[];
  at: number;
  bare?: boolean;
  second?: boolean;
}) {
  const length = lengthOf(way);
  const front = wayOf(at) * length;
  const back = Math.max(front - tail * Math.min(2 - at, 1), 0);
  const [cx, cy] = along(way, front / length);
  return (
    <g className="event" data-second={second || undefined}>
      {Array.from({ length: steps }, (_, i) => {
        // Every step starts closer to the bead than the one before, and lies on it.
        const start = back + ((front - back) * i) / steps;
        return (
          <path
            key={i}
            d={pathOf(way)}
            strokeWidth={2.6 + (2 * i) / steps}
            strokeDasharray={`0 ${start} ${front - start} ${length}`}
          />
        );
      })}
      {/* It is small as it comes out. */}
      <circle
        {...{ cx, cy }}
        r={Math.min(
          front / 2,
          size,
          bare ? Math.max(0, length - front) / 2 : size,
        )}
      />
    </g>
  );
}

/** A line from one service to another, and the events on their way along it. */
export interface Line {
  points: readonly Point[];
  /**
   * How far each event is. It leaves at 0 and has arrived at 1, and at 2 all of
   * its tail is there too.
   */
  events?: readonly number[];
  /** How much of it stays orange behind something that took it, from 0 to 1. */
  lit?: number;
  /** It turns orange behind an event, all the way. Then `lit` keeps it orange. */
  trace?: boolean;
  /** Blue instead of orange, for the second kind of thing. */
  second?: boolean;
  /** Nothing goes along it now. */
  off?: boolean;
  /** It is there already, so only its events are drawn. */
  drawn?: boolean;
  /** A lifeline has no body to hide an event as it arrives. */
  bare?: boolean;
}
/** Follow a span on a trace from request to reply. Both diagrams can use
 * the same times, including spans that repeat on the same connection. */
export function roundTrip(
  now: number,
  trips: readonly {
    from: number;
    to: number;
    arrives?: number;
    leaves?: number;
  }[],
  request: readonly Point[],
  response: readonly Point[],
): readonly Line[] {
  const direction = (points: readonly Point[], reply: boolean): Line => {
    const events: number[] = [];
    let done = false;
    for (const { from, to, arrives, leaves } of trips) {
      const travel = 0.4 * (to - from);
      const start = reply ? (leaves ?? to - travel) : from;
      const finish = reply ? to : (arrives ?? from + travel);
      if (now >= finish) done = true;
      else if (now > start) events.push((now - start) / (finish - start));
    }
    return {
      points,
      events,
      bare: true,
      trace: true,
      second: reply,
      lit: done ? 1 : 0,
    };
  };
  return [direction(request, false), direction(response, true)];
}

/**
 * Lines between services, and above them the events. Draw them before the
 * services where they end, so that an event goes in there.
 */
export function Flows({ lines }: { lines: readonly Line[] }) {
  return (
    <>
      {lines.map(
        ({ points, off, drawn }, i) =>
          !drawn && <Wire key={i} points={points} off={off} />,
      )}
      {/* Above all the others, because some of them share their first part. */}
      {lines.map(({ points, lit = 0, trace, events = [], second }, i) => {
        const far = Math.max(lit, ...(trace ? events.map(wayOf) : []));
        return (
          far > 0 && <Wire key={`lit ${i}`} {...{ points, second }} lit={far} />
        );
      })}
      {lines.map(({ points, events = [], second, bare }, i) => {
        const [[ax, ay], [x, y]] = [points.at(-2)!, points.at(-1)!];
        const last = Math.hypot(x - ax, y - ay);
        // It goes on below the border, so nothing is left to see when it is there.
        const inside: Point = [
          x + ((x - ax) / last) * (size + 2),
          y + ((y - ay) / last) * (size + 2),
        ];
        return events.map((at, n) => (
          <Event
            key={`${i} ${n}`}
            way={bare ? points : [...points, inside]}
            {...{ at, second, bare }}
          />
        ));
      })}
    </>
  );
}

/** An event on its way. See `Line` for how far it is. */
export interface Going<Way extends string> {
  /** Each way is named after its end. */
  to: Way;
  at: number;
}
/** What the events on their way do to the things around them. */
export function effectsOf<Way extends string>(events: readonly Going<Way>[]) {
  const on = (way: Way) =>
    events.flatMap(({ to, at }) => (to === way ? [at] : []));
  const written = (way: Way) => {
    const at = on(way).find((at) => at >= 1);
    return at === undefined ? 1 : 1 - (2 - at) ** 2;
  };
  /** From 0 to 1 and back again, while an event is between two places on its way. */
  const light = (ways: readonly Way[], from: number, to: number) =>
    Math.max(
      0,
      ...ways
        .flatMap(on)
        .map((at) =>
          at > from && at < to
            ? Math.sin(((at - from) / (to - from)) * Math.PI) ** 2
            : 0,
        ),
    );
  return {
    on,
    /** How much of what an event brings is there, from 0 to 1. */
    written,
    /**
     * For a `Log` that ends with entry `last`. It makes room for an event that has
     * nearly arrived, and then the entry is written.
     */
    grown: (last: number, way: Way) =>
      on(way).some((at) => at > 0.6 && at < 1)
        ? { last: last + 1, written: 0 }
        : { last, written: written(way) },
    /** How much a service is lit by what goes in, and by what comes out. */
    entering: (...ways: Way[]) => light(ways, 0.7, 1.9),
    leaving: (...ways: Way[]) => light(ways, 0, 0.6),
    /** Which part of a connector is full, between the way in and the way out. */
    through: (into: Way, out: Way) =>
      [Math.min((on(out)[0] ?? 0) / 0.6, 1), written(into)] as const,
  };
}

/** An event to send, and what has changed when it is there. */
interface Trip<Way extends string, State> {
  to: Way;
  /** Milliseconds until it leaves. */
  wait?: number;
  /** For something that happens `aside`. The event stays where it is until then. */
  halfway?: () => void;
  there: Partial<State>;
}
/** Milliseconds that an event needs to bring its tail in. */
export const ending = 450;
/** The bead arrives at 1. Its tail follows and disappears at 2. */
export const eventAt = (elapsed: number, ms: number) =>
  elapsed < ms
    ? Math.max(0, elapsed / ms)
    : Math.min(2, 1 + (elapsed - ms) / ending);
/** From when an event goes into a program until it comes out again. */
export const inside = ending + 200;
/** Moves events in a picture. `along` says how many milliseconds each way takes. */
export const mover =
  <
    Place extends string,
    Way extends string,
    State extends Live<Place> & { events: readonly Going<Way>[] },
  >(
    set: (change: Partial<State>) => void,
    along: Readonly<Record<Way, number>>,
  ) =>
  /**
   * One sentence, and the events that it is about. The red box is first where they
   * start, and then where they arrive. With `null`, they go at once, because
   * nothing new is to be said.
   */
  async (
    { look, over, pause }: Tools<Place>,
    says: string | null,
    [from, to]: readonly [from: Place, to: Place | null],
    ...trips: readonly Trip<Way, State>[]
  ) => {
    if (says !== null) await look(from, says, 1000);
    const show = (change: Partial<Pick<State, "events" | "focus">>) =>
      set(change as Partial<State>);
    show({ focus: null });
    const [left, before] = [new Set(trips), new Set(trips)];
    const whole = Math.max(
      ...trips.map(({ to, wait = 0 }) => wait + along[to] + ending),
    );
    await over(whole, (part) => {
      const events = trips.flatMap((trip) => {
        const spent = part * whole - (trip.wait ?? 0);
        const at =
          spent < along[trip.to]
            ? spent / along[trip.to]
            : 1 + (spent - along[trip.to]) / ending;
        if (at >= (1 + slow / 2) / 2 && before.delete(trip)) trip.halfway?.();
        if (at >= 1 && left.delete(trip)) set({ focus: to, ...trip.there });
        return at > 0 && at < 2 ? [{ to: trip.to, at }] : [];
      });
      show({ events });
    });
    if (says !== null) await pause(700);
  };
