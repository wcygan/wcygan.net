import type { ReactNode } from "react";
import {
  along,
  Packet,
  pathOf,
  Spot,
  Trail,
  type Box,
  type Flight,
  type Point,
} from "./server";

/**
 * A rack: a switch at the top, and servers below it, each with a cable to the
 * switch. A post brings what is in the servers and what goes over the cables.
 */

export interface Shelves {
  width: number;
  /** The part of a server that isn't cables. */
  unit: number;
  /** How many servers there are. */
  servers: number;
}
const top = { y: 10, h: 38 };
const row = { y: 64, h: 46, step: 52 };

export const heightOf = (servers: number) => row.y + servers * row.step + 4;
/** What the switch shows. */
export const reading: Box = { x: 18, y: top.y + 6, w: 172, h: top.h - 12 };
export const unitOf = ({ unit }: Shelves, i: number): Box => ({
  x: 10,
  y: row.y + i * row.step,
  w: unit,
  h: row.h,
});
const portOf = ({ x, y, w, h }: Box): Box => ({
  x: x + w - 22,
  y: y + h / 2 - 7,
  w: 16,
  h: 14,
});
/** Its port on the switch. */
const plugOf = ({ width, servers }: Shelves, i: number): Box => ({
  x: width - 18 - (servers - i) * 20,
  y: top.y + top.h - 15,
  w: 14,
  h: 12,
});
/** The cable of a server, from its port to the switch. */
export function cableOf(l: Shelves, i: number): Point[] {
  const [port, plug] = [portOf(unitOf(l, i)), plugOf(l, i)];
  const lane = l.width - 24 - i * 6;
  const over = top.y + top.h + 13 - i * 2.4;
  const y = port.y + port.h / 2;
  const x = plug.x + plug.w / 2;
  return [
    [port.x + port.w / 2, y],
    [lane, y],
    [lane, over],
    [x, over],
    [x, plug.y + plug.h / 2],
  ];
}
/** From one server to another, through the switch. */
export const wayOver = (l: Shelves, from: number, to: number) => [
  ...cableOf(l, from),
  ...cableOf(l, to).reverse(),
];
const port = ({ x, y, w, h }: Box) => (
  <rect className="port" {...{ x, y }} width={w} height={h} rx={1} />
);

type Trip = Omit<Flight<never>, "from" | "to"> & {
  key: string;
  points: readonly Point[];
};
/** The rack, with everything on its cables. The servers are its children. */
export function Rack({
  l,
  shows,
  trips,
  focus,
  children,
}: {
  l: Shelves;
  /** The text on the switch, which begins at 28, 34. */
  shows: ReactNode;
  trips: readonly Trip[];
  focus: Box | null;
  children: ReactNode;
}) {
  const all = Array.from({ length: l.servers }, (_, i) => i);
  return (
    <>
      <rect
        className="rack"
        width={l.width}
        height={heightOf(l.servers)}
        rx={14}
      />
      <rect
        className="switch"
        x={10}
        y={top.y}
        width={l.width - 20}
        height={top.h}
        rx={4}
      />
      <rect
        className="screen"
        x={reading.x}
        y={reading.y}
        width={reading.w}
        height={reading.h}
        rx={3}
      />
      {shows}
      {all.map((i) => (
        <path key={i} className="patch" d={pathOf(cableOf(l, i))} />
      ))}
      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      {all.map((i) => (
        <g key={i}>{port(plugOf(l, i))}</g>
      ))}
      {children}
      <Spot box={focus} />
      {trips.map(({ key, points, at, text, second }) => (
        <Packet key={key} {...{ points, at, text, second }} w={46} />
      ))}
    </>
  );
}

/** One server in a rack. What it holds is between its name and its port. */
export function Unit({
  box,
  name,
  on,
  talks,
  children,
}: {
  box: Box;
  name: string;
  on: boolean;
  /** Something arrives, or leaves. */
  talks: boolean;
  children: ReactNode;
}) {
  const { x, y, w, h } = box;
  return (
    <g data-off={!on || undefined}>
      <rect className="unit" {...{ x, y }} width={w} height={h} rx={3} />
      <rect className="ear" {...{ x, y }} width={7} height={h} rx={3} />
      <text className="host" x={x + 16} y={y + 29}>
        {name}
      </text>
      <circle
        className="led"
        data-on={(on && !talks) || undefined}
        data-busy={(on && talks) || undefined}
        cx={x + 37}
        cy={y + 23}
        r={3.5}
      />
      {children}
      {port(portOf(box))}
    </g>
  );
}

/** A heartbeat on its way: too small to say anything but "I am here". */
export function Pulse({
  points,
  at,
}: {
  points: readonly Point[];
  at: number;
}) {
  const [cx, cy] = along(points, at);
  return <circle className="pulse" {...{ cx, cy }} r={4.5} />;
}
