/**
 * Ways the film can begin: where the camera hangs, high above some part of the shore, and the place on the water it looks toward. This is all that the page
 * has to know before the scene arrives, to show the right still picture. Where the boats are comes with the scene: scripts/film/lineups.ts finds good places for them.
 */
type P = readonly [x: number, z: number];
export interface Opening {
  id: string;
  eye: readonly [x: number, y: number, z: number];
  toward: P;
}
/** Where the horizon crosses every first picture, from 0 in the middle to 1 at the top. */
export const SKY = 0.5;
/** So many dots has the blurred picture of a beginning. */
export const BLUR = { wide: 16, high: 20 };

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
    id: "Williams Bay beach",
    eye: [230, 95, -755],
    toward: [200, -330],
  },
  {
    id: "Riviera",
    eye: [8190, 103, -2240],
    toward: [8200, -1800],
  },
  {
    id: "yacht club",
    eye: [225, 104, 2885],
    toward: [270, 2450],
  },
  {
    id: "Yerkes lawn",
    eye: [-422, 108, 430],
    toward: [35, 230],
  },
  {
    id: "Stone Manor",
    eye: [8610, 108, -1230],
    toward: [8200, -1120],
  },
  {
    id: "Fontana",
    eye: [-2965, 102, 2850],
    toward: [-2560, 2690],
  },
  {
    id: "the Narrows",
    eye: [5085, 106, 895],
    toward: [4870, 530],
  },
  {
    id: "west lawn",
    eye: [-323, 104, -374],
    toward: [80, -130],
  },
  {
    id: "Green Gables",
    eye: [6080, 112, -612],
    toward: [6060, -180],
  },
  {
    id: "Black Point",
    eye: [2334, 108, 1636],
    toward: [2450, 1210],
  },
  {
    id: "Cisco Bay",
    eye: [2306, 110, -509],
    toward: [2330, -80],
  },
  {
    id: "marina",
    eye: [490, 98, -695],
    toward: [335, -300],
  },
  {
    id: "Big Foot Beach",
    eye: [8420, 98, 551],
    toward: [8030, 330],
  },
  {
    id: "college",
    eye: [-1624, 110, 709],
    toward: [-1340, 1040],
  },
  {
    id: "country club",
    eye: [5660, 106, 1395],
    toward: [5560, 970],
  },
  {
    id: "Cedar Point",
    eye: [715, 106, 560],
    toward: [468, 160],
  },
];

/** The name of the file that a visit begins with. */
export const startOf = (opening: number, tall: boolean) =>
  `start-${opening}-${tall ? "tall" : "wide"}.bin`;
/** How far the clouds are turned around the horizon, in radians, so that each opening has a sky of its own. Their light is painted on, so it only suits a turn of about 1 or less. */
export const cloudsAt = (opening: number) =>
  (((opening * 7) % 16) / 15 - 0.5) * 1.8;

/** How many different first pictures there are: each opening with two sets of boats. */
export const BEGINNINGS = OPENINGS.length * 2;
/** The opening of a first picture, and the number of its set of boats. */
export const beginning = (n: number) => ({
  opening: OPENINGS[n % OPENINGS.length],
  set: Math.floor(n / OPENINGS.length) % 2,
});
