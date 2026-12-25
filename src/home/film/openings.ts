/**
 * Ways the film can begin: where the camera hangs, high above the shore on one side of the bay or the other, and the place in the bay it looks toward. This is all that the page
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
/** The shape of the sketches. It shows all that either of the stills does. */
export const SKETCH = { up: 0.543, wide: 1.714 };

export const OPENINGS: Opening[] = [
  {
    id: "beach",
    eye: [230, 95, -755],
    toward: [200, -330],
    starts: [2, 143],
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
    id: "east end",
    eye: [680, 108, -620],
    toward: [380, -320],
    starts: [67, 53],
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
    id: "northwest corner",
    eye: [-300, 114, -588],
    toward: [110, -262],
    starts: [89, 44],
    sky: 0.5,
  },
  {
    id: "west lawn",
    eye: [-250, 98, -330],
    toward: [130, -100],
    starts: [13, 1],
    sky: 0.5,
  },
  {
    id: "west piers",
    eye: [-320, 104, -20],
    toward: [110, 90],
    starts: [14, 9],
    sky: 0.5,
  },
  {
    id: "west shore",
    eye: [-330, 108, 180],
    toward: [90, 195],
    starts: [56, 41],
    sky: 0.5,
  },
  {
    id: "below Yerkes",
    eye: [-422, 108, 430],
    toward: [35, 230],
    starts: [31, 336],
    sky: 0.5,
  },
  {
    id: "Conference Point",
    eye: [-425, 110, 560],
    toward: [-60, 236],
    starts: [101, 408],
    sky: 0.5,
  },
  {
    id: "east shore",
    eye: [790, 96, -330],
    toward: [470, -60],
    starts: [8, 0],
    sky: 0.5,
  },
  {
    id: "east moorings",
    eye: [810, 104, -120],
    toward: [460, 130],
    starts: [30, 17],
    sky: 0.5,
  },
  {
    id: "east woods",
    eye: [805, 112, 20],
    toward: [450, 215],
    starts: [14, 2],
    sky: 0.5,
  },
  {
    id: "Cedar Point",
    eye: [715, 106, 560],
    toward: [468, 160],
    starts: [1, 14],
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
