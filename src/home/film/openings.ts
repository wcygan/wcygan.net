/**
 * Ways the film can begin: where the camera hangs, high above the north shore, and the place in the bay it looks toward. This is all that the page
 * has to know before the scene arrives, to show the right still picture.
 */
type P = readonly [x: number, z: number];
export interface Opening {
  id: string;
  eye: readonly [x: number, y: number, z: number];
  toward: P;
  /** Two numbers for setting out the boats that put the Baja near the middle of the first picture, whatever the shape of the window. */
  starts: readonly [number, number];
  /** Where the horizon crosses the picture, from 0 in the middle to 1 at the top. */
  sky: number;
}

/** Height of the first picture in degrees. Narrow windows see a little more. */
export const openingHeight = (wide: number) => {
  const u = Math.min(1, Math.max(0, (1.45 - wide) / 0.95));
  return 44 + 13 * u * u * (3 - 2 * u);
};

/** The shapes of the still pictures: for upright windows, up to `until` times as wide as they are high, and for all others. `up` is half the height of the view, as a tangent, and `wide` how many times as wide as high it is. */
export const SHAPES = {
  tall: { until: 0.8, up: 0.543, wide: 0.75 },
  wide: { until: Infinity, up: 0.5085, wide: 1.83 },
};

export const OPENINGS: Opening[] = [
  {
    id: "beach",
    eye: [230, 95, -755],
    toward: [200, -330],
    starts: [2, 143],
    sky: 0.5,
  },
  {
    id: "park",
    eye: [420, 110, -740],
    toward: [230, -300],
    starts: [18, 5],
    sky: 0.5,
  },
  {
    id: "village",
    eye: [60, 120, -720],
    toward: [190, -260],
    starts: [137, 73],
    sky: 0.5,
  },
  {
    id: "east piers",
    eye: [600, 85, -640],
    toward: [330, -330],
    starts: [53, 136],
    sky: 0.5,
  },
  {
    id: "swim piers",
    eye: [330, 90, -740],
    toward: [260, -330],
    starts: [127, 3],
    sky: 0.5,
  },
  {
    id: "lawn",
    eye: [150, 100, -745],
    toward: [240, -320],
    starts: [5, 7],
    sky: 0.5,
  },
  {
    id: "marina",
    eye: [500, 98, -720],
    toward: [330, -310],
    starts: [149, 42],
    sky: 0.5,
  },
  {
    id: "west end",
    eye: [10, 105, -700],
    toward: [150, -300],
    starts: [25, 39],
    sky: 0.5,
  },
  {
    id: "highest",
    eye: [280, 125, -755],
    toward: [330, -270],
    starts: [118, 95],
    sky: 0.5,
  },
  {
    id: "east end",
    eye: [680, 108, -620],
    toward: [380, -320],
    starts: [67, 53],
    sky: 0.5,
  },
  {
    id: "lowest",
    eye: [110, 82, -730],
    toward: [130, -320],
    starts: [72, 34],
    sky: 0.5,
  },
  {
    id: "across the bay",
    eye: [380, 92, -745],
    toward: [180, -310],
    starts: [117, 112],
    sky: 0.5,
  },
];

/** How many different first pictures there are: each opening with either of its starts. */
export const BEGINNINGS = OPENINGS.length * 2;
/** The opening of a first picture, and the number that sets out its boats. */
export const beginning = (n: number) => {
  const opening = OPENINGS[n % OPENINGS.length];
  return {
    opening,
    boats: opening.starts[Math.floor(n / OPENINGS.length) % 2],
  };
};
