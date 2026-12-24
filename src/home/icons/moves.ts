import type { IconId } from "../links";

/** Three columns, the way a shader takes them. */
export type Turn = readonly number[];
type Move = (t: number) => { at: readonly [x: number, y: number]; turn: Turn };

const FULL = Math.PI * 2;

const about = {
  x: (a: number): Turn => {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return [1, 0, 0, 0, c, s, 0, -s, c];
  },
  y: (a: number): Turn => {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return [c, 0, -s, 0, 1, 0, s, 0, c];
  },
  z: (a: number): Turn => {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return [c, s, 0, -s, c, 0, 0, 0, 1];
  },
};

/** The last one happens first. */
const turns = (...all: Turn[]): Turn =>
  all.reduce((a, b) =>
    Array.from({ length: 9 }, (_, i) => {
      const column = 3 * Math.floor(i / 3);
      const row = i % 3;
      return (
        a[row]! * b[column]! +
        a[3 + row]! * b[column + 1]! +
        a[6 + row]! * b[column + 2]!
      );
    }),
  );
const tilt = (x: number, y: number, z: number) =>
  turns(about.x(x), about.y(y), about.z(z));

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where each icon is, and how it is turned, at a time in seconds. */
export const MOVES: Record<IconId, Move> = {
  // A coin that turns, slows down whenever a face is toward the reader, and bobs.
  github(t) {
    const phase = (t / 7) * FULL;
    return {
      at: [0, 0.07 * Math.sin(t * 1.5)],
      turn: turns(
        tilt(0.2, -0.35, 0.03),
        about.y(phase - 0.4 * Math.sin(2 * phase)),
      ),
    };
  },
  // A tile that turns the other way while it goes around a small circle.
  linkedin(t) {
    const phase = (t / 8.5) * FULL;
    return {
      at: [0.07 * Math.cos(t * 0.9), 0.07 * Math.sin(t * 0.9)],
      turn: turns(
        tilt(0.2, 0.35, -0.03),
        about.y(0.4 * Math.sin(2 * phase) - phase),
      ),
    };
  },
  // A die that never stops tumbling, and hops now and then.
  projects(t) {
    const every = 3.6;
    const beat = (t % every) / every;
    const hop = beat < 0.3 ? Math.sin((beat / 0.3) * Math.PI) : 0;
    const phase =
      (t / 9) * FULL + 0.5 * (Math.floor(t / every) + smooth(0, 0.3, beat));
    return {
      at: [0, 0.34 * hop - 0.04],
      turn: turns(about.y(phase), about.x(2 * phase), tilt(0.5, -0.66, 0)),
    };
  },
  // A quill that writes a line of loops, lifts off, and goes back for the next line.
  writing(t) {
    const beat = (t % 4.4) / 4.4;
    const down = 1 - smooth(0.7, 0.76, beat) + smooth(0.95, 1, beat);
    const along = smooth(0, 0.72, beat) - smooth(0.74, 0.98, beat);
    const loop = t * 9;
    return {
      at: [
        -0.3 + 0.6 * along + 0.05 * Math.sin(loop) * down,
        0.1 * Math.cos(loop) * down + 0.22 * (1 - down),
      ],
      turn: tilt(
        0.1 + 0.06 * Math.sin(loop) * down,
        -0.3 + 0.35 * Math.sin(t * 0.7),
        -0.62 + 0.07 * Math.sin(loop + 0.8) * down - 0.1 * along,
      ),
    };
  },
  // A sheet that sways like one falling through the air.
  resume(t) {
    const s = Math.sin(t * 1.25);
    const c = Math.cos(t * 1.25);
    return {
      at: [0.2 * s, 0.06 - 0.12 * Math.abs(s) + 0.03 * Math.sin(t * 0.6)],
      turn: tilt(0.12 + 0.22 * c * s, 0.3 + 0.55 * c, 0.05 - 0.2 * s),
    };
  },
};

/** The moment that the stills show, in seconds. The moving icons start from there. */
export const START: Record<IconId, number> = {
  github: 0.35,
  linkedin: 0.35,
  projects: 2.1,
  writing: 1.6,
  resume: 0.35,
};
