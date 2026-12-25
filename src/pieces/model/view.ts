import type { Vector } from "./path";

/** Where the reader stands. Lengths are in millimeters, and y is up. */
export interface ModelView {
  /** Degrees to the right of the front, and above the ground. */
  turn: number;
  lean: number;
  /** What is in the middle of the picture. */
  at: Vector;
  /** How much of the model fits across the picture. */
  across: number;
}

/** Degrees. A long lens, so that a model sits well beside the flat pictures. */
export const LENS = 11;
export const DEGREE = Math.PI / 180;

/** How far away the reader is, for a picture of this shape. */
const distance = ({ across }: ModelView, aspect: number) =>
  across / 2 / (Math.tan((LENS / 2) * DEGREE) * aspect);

/** Where the reader's eye is, for a picture of this shape. */
export function eye(view: ModelView, aspect: number): Vector {
  const [turn, lean] = [view.turn * DEGREE, view.lean * DEGREE];
  const far = distance(view, aspect);
  return [
    view.at[0] + far * Math.sin(turn) * Math.cos(lean),
    view.at[1] + far * Math.sin(lean),
    view.at[2] + far * Math.cos(turn) * Math.cos(lean),
  ];
}

/** Where a point is in the picture, as parts of its width and its height. */
export function project(
  view: ModelView,
  aspect: number,
  point: Vector,
): [number, number] {
  const [turn, lean] = [view.turn * DEGREE, view.lean * DEGREE];
  const [x, y, z] = point.map((v, i) => v - view.at[i]!) as [
    number,
    number,
    number,
  ];
  const right = x * Math.cos(turn) - z * Math.sin(turn);
  const forth = x * Math.sin(turn) + z * Math.cos(turn);
  const up = y * Math.cos(lean) - forth * Math.sin(lean);
  const far = distance(view, aspect);
  const near = far / (far - (y * Math.sin(lean) + forth * Math.cos(lean)));
  return [
    0.5 + (right * near) / view.across,
    0.5 - (up * near * aspect) / view.across,
  ];
}
