import type { ReactNode } from "react";
import { along, type Box, type Point } from "./server";

/** Nodes on a ring, their timers, and the paths between them. */

/** The server and the browser agree about two decimals, but not about all. */
const tidy = (n: number) => Math.round(n * 100) / 100;

/** The places of `n` nodes on a ring. The first one is at the top. */
export const ringOf = ([x, y]: Point, radius: number, n: number) =>
  Array.from({ length: n }, (_, i): Point => {
    const turn = (i / n) * 2 * Math.PI;
    return [
      tidy(x + radius * Math.sin(turn)),
      tidy(y - radius * Math.cos(turn)),
    ];
  });

/** From the edge of one node to the edge of another. */
export function between(
  [ax, ay]: Point,
  [x, y]: Point,
  from: number,
  to = from,
): [Point, Point] {
  const far = Math.hypot(x - ax, y - ay);
  const [dx, dy] = [(x - ax) / far, (y - ay) / far];
  return [
    [tidy(ax + dx * from), tidy(ay + dy * from)],
    [tidy(x - dx * to), tidy(y - dy * to)],
  ];
}

/** A gently curved connection. Both ends meet their circles at a right angle. */
export function arcOf(a: Point, b: Point, radius: number, bend = 18): Point[] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const distance = Math.hypot(dx, dy);
  const control: Point = [
    (a[0] + b[0]) / 2 - (bend * dy) / distance,
    (a[1] + b[1]) / 2 + (bend * dx) / distance,
  ];
  const [start] = between(a, control, radius, 0);
  const [end] = between(b, control, radius, 0);
  return Array.from({ length: 25 }, (_, i): Point => {
    const t = i / 24;
    const at = (n: 0 | 1) =>
      tidy(
        (1 - t) ** 2 * start[n] + 2 * t * (1 - t) * control[n] + t * t * end[n],
      );
    return [at(0), at(1)];
  });
}

/** One node, and what is written on it. Its middle is at 0, 0. */
export function Node({
  at: [x, y],
  r,
  hot = false,
  second = false,
  leads = false,
  off = false,
  children,
}: {
  at: Point;
  r: number;
  hot?: boolean;
  /** Blue, for the second one to follow. */
  second?: boolean;
  /** It is in charge of the others. */
  leads?: boolean;
  /** It doesn't run. */
  off?: boolean;
  children?: ReactNode;
}) {
  return (
    <g
      className="node"
      data-hot={hot || undefined}
      data-second={second || undefined}
      data-leads={leads || undefined}
      data-off={off || undefined}
      transform={`translate(${x} ${y})`}
    >
      <circle r={r} />
      {children}
    </g>
  );
}

/** A leader keeps its crown until it steps down or fails.
 * The accompanying words name the role even without color. */
export function Crown({ x, y }: { x: number; y: number }) {
  return (
    <g
      className="crown"
      transform={`translate(${x} ${y})`}
      fill="var(--pieces-gold)"
      stroke="var(--pieces-gold-edge)"
      strokeWidth={1.65}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M-9 -5.5L-4 -1L0 -8L4 -1L9 -5.5L7 5H-7Z" />
      <path d="M-6.5 7.5H6.5" />
    </g>
  );
}

/** A confirmed crash, distinct from a follower suspecting a failure. */
export function Skull({ x, y }: { x: number; y: number }) {
  return (
    <g className="skull" transform={`translate(${x} ${y})`}>
      <path
        fill="var(--pieces-ink)"
        d="M-9 -1C-9 -12 9 -12 9 -1Q9 3 5.5 4.5V8Q5.5 9 4.5 9H-4.5Q-5.5 9 -5.5 8V4.5Q-9 3 -9 -1Z"
      />
      <path
        fill="var(--pieces-page)"
        d="M-6 -1a2.35 2.35 0 1 1 4.7 0a2.35 2.35 0 1 1-4.7 0 M1.3 -1a2.35 2.35 0 1 1 4.7 0a2.35 2.35 0 1 1-4.7 0 M0 1L1.5 4H-1.5Z M-2.2 6h1.3v3h-1.3z M.9 6h1.3v3h-1.3z"
      />
    </g>
  );
}

/** The outline of a standing cylinder, and the front edge of its lid. */
export function cylinderOf({ x, y, w, h }: Box, lid: number) {
  const round = `a${w / 2} ${lid} 0 0`;
  return [
    `M${x} ${y + lid}${round} 1 ${w} 0v${h - 2 * lid}${round} 1 ${-w} 0z`,
    `M${x} ${y + lid}${round} 0 ${w} 0`,
  ] as const;
}

/** How much is left of the time that a node waits, as a ring around it. */
export function Countdown({
  at: [x, y],
  r,
  left,
}: {
  at: Point;
  r: number;
  /** From 0 to 1, for a whole ring. */
  left: number;
}) {
  return (
    <circle
      className="countdown"
      cx={x}
      cy={y}
      r={r}
      pathLength={100}
      strokeDasharray={`${tidy(Math.max(left, 0) * 100)} 100`}
      transform={`rotate(-90 ${x} ${y})`}
    />
  );
}

/** A message that is too small for words, such as a heartbeat. */
export function Pulse({
  points,
  at,
  hot = false,
}: {
  points: readonly Point[];
  at: number;
  /** It is what the picture follows. */
  hot?: boolean;
}) {
  const [cx, cy] = along(points, at);
  return (
    <circle
      className="pulse"
      data-hot={hot || undefined}
      {...{ cx, cy }}
      r={hot ? 8 : 4.5}
    />
  );
}
