/**
 * The lower 48 states as one piece, for pictures about where things are. The
 * outline is simplified to about 150 points: it gives context, not borders.
 */
import { group, record, type Group, type Point } from "./scene";

// Longitude and latitude, from Cape Flattery along the northern border and around.
const OUTLINE =
  "-124.7,48.4 -123.1,48.2 -122.8,49 -116,49 -110,49 -104,49 -97.2,49 -95.2,49 -94.6,48.7 -93,48.6 -91.5,48.1 -89.6,48 -91.2,47.1 -92.1,46.8 -90.9,46.9 -90.4,46.6 -89,46.95 -88,47.45 -88.4,46.9 -87.4,46.5 -86,46.65 -84.9,46.75 -84.4,46.5 -84,46 -84.7,45.95 -85.6,46.05 -86.6,45.85 -87.6,45.1 -88,44.55 -87.2,45.15 -87.6,44.2 -87.9,43 -87.6,41.8 -87.1,41.65 -86.4,42.2 -86.25,43.1 -86.5,43.8 -86.2,44.7 -85.5,45.15 -84.75,45.75 -83.5,45.3 -83.3,44.3 -83.9,43.7 -82.95,44.05 -82.45,43 -83.1,42.2 -83.4,41.7 -82.5,41.4 -81.7,41.5 -80.2,42.1 -78.9,42.85 -79,43.27 -77.5,43.27 -76.4,43.5 -76.2,44 -74.8,45 -71.5,45 -70.8,45.35 -70.1,46.5 -69.2,47.45 -68.3,47.35 -67.8,47.05 -67.8,45.7 -67,44.85 -68.6,44.3 -70.2,43.6 -70.8,42.8 -71,42.3 -70.6,41.95 -70.2,42.05 -69.95,41.65 -70.7,41.55 -72.9,41.2 -72,41.05 -73.95,40.58 -74.1,39.75 -74.9,38.95 -75.5,39.4 -75.1,38.6 -75.95,37.2 -76,36.85 -75.5,35.25 -76.5,34.65 -77.9,33.9 -79.2,33.15 -80.9,32.05 -81.4,30.7 -80.55,28.45 -80.05,26.8 -80.3,25.35 -81.1,25.2 -81.8,26.1 -82.8,27.8 -82.7,28.8 -84,30.1 -85.3,29.7 -86.3,30.4 -88.1,30.3 -89.6,30.2 -89.1,29.1 -90.2,29.15 -91.4,29.5 -93.8,29.7 -94.8,29.3 -96.2,28.4 -97.2,27.6 -97.2,25.95 -99.1,26.4 -99.6,27.6 -101,29.4 -102.3,29.85 -103.2,29 -104.6,29.7 -106.5,31.75 -108.2,31.75 -108.2,31.35 -111.1,31.35 -114.8,32.5 -117.1,32.55 -118.4,33.8 -120.6,34.55 -121.9,36.6 -122.5,37.75 -123.8,39.3 -124.35,40.4 -124.1,41.8 -124.5,42.85 -124,44.7 -123.95,46.2";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
// Albers' equal-area projection, with the usual settings for the United States.
const [south, north, middle, center] = [29.5, 45.5, 37.5, -96].map(rad) as [
  number,
  number,
  number,
  number,
];
const cone = (Math.sin(south) + Math.sin(north)) / 2;
const c = Math.cos(south) ** 2 + 2 * cone * Math.sin(south);
const radius = (latitude: number) =>
  Math.sqrt(c - 2 * cone * Math.sin(latitude)) / cone;
function project(latitude: number, longitude: number): Point {
  const turn = cone * (rad(longitude) - center);
  const r = radius(rad(latitude));
  return [r * Math.sin(turn), r * Math.cos(turn) - radius(middle)];
}
const outline = OUTLINE.split(" ").map((pair) => {
  const [longitude, latitude] = pair.split(",").map(Number) as [number, number];
  return project(latitude, longitude);
});
const xs = outline.map((p) => p[0]);
const ys = outline.map((p) => p[1]);
const [left, right] = [Math.min(...xs), Math.max(...xs)];
const [top, bottom] = [Math.min(...ys), Math.max(...ys)];

/** The map, `across` records wide, and where a place sits on it. */
export function usa(across: number): {
  land: Group;
  at: (latitude: number, longitude: number) => Point;
  down: number;
} {
  const k = across / (right - left);
  const fix = ([x, y]: Point): Point => [
    (x - (left + right) / 2) * k,
    (y - (top + bottom) / 2) * k,
  ];
  const land = record("", {
    points: outline.map(fix),
    w: across,
    d: (bottom - top) * k,
    r: 0,
    h: 0.14,
    paint: "board",
    under: true,
  });
  return {
    land: group(land.items, [0, 0]),
    at: (latitude, longitude) => fix(project(latitude, longitude)),
    down: (bottom - top) * k,
  };
}
