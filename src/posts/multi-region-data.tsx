import { useState } from "react";
import {
  Choice,
  database,
  gone,
  group,
  line,
  move,
  note,
  onPhone,
  person,
  Picture,
  place,
  px,
  record,
  touch,
  union,
  type Group,
  type Point,
  type Scene,
} from "~/pieces";

/**
 * The lower 48 states, from Cape Flattery along the northern border and around,
 * as longitude and latitude. About 130 points give context, not borders.
 */
const OUTLINE =
  "-124.7,48.4 -123.1,48.2 -122.8,49 -116,49 -110,49 -104,49 -97.2,49 -95.2,49 -94.6,48.7 -93,48.6 -91.5,48.1 -89.6,48 -91.2,47.1 -92.1,46.8 -90.9,46.9 -90.4,46.6 -89,46.95 -88,47.45 -88.4,46.9 -87.4,46.5 -86,46.65 -84.9,46.75 -84.4,46.5 -84,46 -84.7,45.95 -85.6,46.05 -86.6,45.85 -87.6,45.1 -88,44.55 -87.2,45.15 -87.6,44.2 -87.9,43 -87.6,41.8 -87.1,41.65 -86.4,42.2 -86.25,43.1 -86.5,43.8 -86.2,44.7 -85.5,45.15 -84.75,45.75 -83.5,45.3 -83.3,44.3 -83.9,43.7 -82.95,44.05 -82.45,43 -83.1,42.2 -83.4,41.7 -82.5,41.4 -81.7,41.5 -80.2,42.1 -78.9,42.85 -79,43.27 -77.5,43.27 -76.4,43.5 -76.2,44 -74.8,45 -71.5,45 -70.8,45.35 -70.1,46.5 -69.2,47.45 -68.3,47.35 -67.8,47.05 -67.8,45.7 -67,44.85 -68.6,44.3 -70.2,43.6 -70.8,42.8 -71,42.3 -70.6,41.95 -70.2,42.05 -69.95,41.65 -70.7,41.55 -72.9,41.2 -72,41.05 -73.95,40.58 -74.1,39.75 -74.9,38.95 -75.5,39.4 -75.1,38.6 -75.95,37.2 -76,36.85 -75.5,35.25 -76.5,34.65 -77.9,33.9 -79.2,33.15 -80.9,32.05 -81.4,30.7 -80.55,28.45 -80.05,26.8 -80.3,25.35 -81.1,25.2 -81.8,26.1 -82.8,27.8 -82.7,28.8 -84,30.1 -85.3,29.7 -86.3,30.4 -88.1,30.3 -89.6,30.2 -89.1,29.1 -90.2,29.15 -91.4,29.5 -93.8,29.7 -94.8,29.3 -96.2,28.4 -97.2,27.6 -97.2,25.95 -99.1,26.4 -99.6,27.6 -101,29.4 -102.3,29.85 -103.2,29 -104.6,29.7 -106.5,31.75 -108.2,31.75 -108.2,31.35 -111.1,31.35 -114.8,32.5 -117.1,32.55 -118.4,33.8 -120.6,34.55 -121.9,36.6 -122.5,37.75 -123.8,39.3 -124.35,40.4 -124.1,41.8 -124.5,42.85 -124,44.7 -123.95,46.2";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Albers' equal-area projection, with the usual settings for the United States. */
const project = (() => {
  const [south, north, middle] = [rad(29.5), rad(45.5), rad(37.5)];
  const cone = (Math.sin(south) + Math.sin(north)) / 2;
  const c = Math.cos(south) ** 2 + 2 * cone * Math.sin(south);
  const radius = (latitude: number) =>
    Math.sqrt(c - 2 * cone * Math.sin(latitude)) / cone;
  return (latitude: number, longitude: number): Point => {
    const turn = cone * rad(longitude + 96);
    const r = radius(rad(latitude));
    return [r * Math.sin(turn), r * Math.cos(turn) - radius(middle)];
  };
})();
const border = OUTLINE.split(" ").map((pair) => {
  const [longitude, latitude] = pair.split(",").map(Number);
  return project(latitude!, longitude!);
});
const sides = [0, 1].map((axis) => {
  const all = border.map((p) => p[axis]!);
  return [Math.min(...all), Math.max(...all)] as const;
});
const [[left, right], [top, bottom]] = sides as [Point, Point];

type Way = "near" | "home" | "down";
const regions = ["OR", "TX", "VA"] as const;
type Region = (typeof regions)[number];

const route =
  (way: Way): Scene =>
  () => {
    const phone = onPhone();
    const scale = px(phone ? 334 : 620) / (right - left);
    const fix = ([x, y]: Point): Point => [
      (x - (left + right) / 2) * scale,
      (y - (top + bottom) / 2) * scale,
    ];
    const at = (latitude: number, longitude: number) =>
      fix(project(latitude, longitude));
    // Everything else stands on the land.
    const thick = 0.14;
    const land = record("", {
      points: border.map(fix),
      w: (right - left) * scale,
      d: (bottom - top) * scale,
      h: thick,
      paint: "board",
    });
    const w = phone ? 0.94 : 1.2;
    // Seattle and Oregon are too close for an arrow, so each moves a little.
    const oregon = at(phone ? 43.4 : 42.6, -120.6);
    const seattle: Point = [oregon[0], at(phone ? 52 : 47.4, -120.6)[1]];
    const where: Record<Region, Point> = {
      OR: oregon,
      TX: at(32.9, -97),
      VA: at(38.4, -79.2),
    };
    const hot = { near: "OR", home: "VA", down: "TX" }[way];
    const version = { OR: 18, TX: 19, VA: 19 };
    const small = (g: Group, k: number): Group =>
      group(
        g.items.map((i) =>
          i.kind === "piece"
            ? {
                ...i,
                x: i.x * k,
                y: i.y * k,
                w: i.w * k,
                d: i.d * k,
                r: i.r * k,
              }
            : i,
        ),
        g.mid,
      );
    const go = (from: Point, to: Point, start: number, end: number) => {
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const far = Math.hypot(dx, dy);
      const along = (t: number): Point => [
        from[0] + (dx * t) / far,
        from[1] + (dy * t) / far,
      ];
      return line([along(start), along(far - end)], {
        arrow: true,
        over: true,
        paint: "follow",
      });
    };
    const edge = w / 2 + touch();
    const says: Record<Way, string> = {
      near: phone ? "Oregon is nearest" : "Oregon is the nearest region",
      home: phone
        ? "Oregon asks Virginia"
        : "This account lives in Virginia, so Oregon asks Virginia",
      down: phone
        ? "Texas has every change"
        : "Texas has every change, and Oregon is one behind",
    };
    const all = union(
      land,
      ...regions.map((name) =>
        place(
          database(name, {
            id: name,
            w,
            z: thick,
            ...(way === "down" && name === "VA"
              ? gone
              : { h: 0.3, paint: name === hot ? "follow" : "machine" }),
          }),
          ...where[name],
        ),
      ),
      ...(way === "down"
        ? regions.map((name) =>
            place(
              note(name === "VA" ? "down" : `version ${version[name]}`, {
                align: "middle",
                quiet: name !== hot,
              }),
              where[name][0],
              where[name][1] + w / 2 + px(13),
            ),
          )
        : []),
      place(
        small(person({ id: "you", z: thick }), phone ? 0.72 : 1),
        ...seattle,
      ),
      move(
        note("Seattle"),
        seattle[0] + (phone ? 0.36 : 0.48) + px(8),
        seattle[1],
      ),
      go(seattle, oregon, (phone ? 0.19 : 0.26) + touch(), edge),
      ...(way === "near"
        ? []
        : [go(oregon, where[way === "home" ? "VA" : "TX"], edge, edge)]),
    );
    return union(all, move(note(says[way]), land.box[0], all.box[1] - px(24)));
  };
const ways = [
  { value: "near", label: "Nearest region" },
  { value: "home", label: "Home region" },
  { value: "down", label: "Virginia is down" },
] as const;
const scenes = {
  near: route("near"),
  home: route("home"),
  down: route("down"),
};
const labels: Record<Way, string> = {
  near: "A reader in Seattle is sent to the nearest region, Oregon.",
  home: "The reader's account lives in Virginia, so Oregon passes the request on to Virginia.",
  down: "Virginia is down. Oregon passes the request on to Texas, which has version 19 of the account. Oregon only has version 18.",
};

export function Regions() {
  const [way, setWay] = useState<Way>("near");
  return (
    <Picture
      scene={scenes[way]}
      room={Object.values(scenes)}
      label={labels[way]}
    >
      <Choice
        label="How a request is sent"
        options={ways}
        value={way}
        onChange={setWay}
      />
    </Picture>
  );
}
