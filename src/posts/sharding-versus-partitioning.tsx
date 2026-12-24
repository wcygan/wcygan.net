import { useState } from "react";
import {
  captioned,
  Picture,
  record,
  Switch,
  union,
  type Group,
  type PieceOptions,
  type Point,
  type Scene,
} from "~/pieces";
import { arc, corners } from "~/pieces/shapes";

/** One disk of data, cut into equal parts. */
function slices(parts: readonly PieceOptions[], r = 1.72): Group {
  const turn = 360 / parts.length;
  const radians = Math.PI / 180;
  const gap = 0.04;
  // Moved out from the middle, so the gaps are as wide there as at the edge.
  const out = gap / Math.sin((turn / 2) * radians);
  const ease = gap / r / radians;
  return union(
    ...parts.map((part, i) => {
      const from = turn * i - 90;
      const middle = (from + turn / 2) * radians;
      const edge = arc(0, 0, r - out, from + ease, from + turn - ease);
      return record("", {
        w: r * 2,
        d: r * 2,
        ...part,
        points: corners([
          [0, 0, 0.05],
          ...edge.map(
            ([x, y], k) =>
              [x, y, k === 0 || k === edge.length - 1 ? 0.09 : 0] as const,
          ),
        ]).map(
          ([x, y]): Point => [
            x + out * Math.cos(middle),
            y + out * Math.sin(middle),
          ],
        ),
      });
    }),
  );
}

const query =
  (named: boolean): Scene =>
  () => {
    const drum = { round: true, paint: "machine", h: 0.42 } as const;
    /** With the key, only the second part can hold the row. */
    const data = (i: number): PieceOptions => ({
      z: 0.42,
      h: 0.27,
      paint: !named || i === 1 ? "follow" : "record",
    });
    const one = union(
      record("", { ...drum, w: 4 }),
      slices([0, 1, 2].map(data)),
    );
    const three = union(
      ...(
        [
          [-1.45, -0.7],
          [1, -1.3],
          [0.35, 1.35],
        ] as const
      ).flatMap(([x, y], i) => [
        record("", { ...drum, w: 1.9, x, y }),
        record("", { ...data(i), round: true, w: 1.36, x, y }),
      ]),
    );
    const centered = (g: Group): Group => ({
      ...g,
      mid: [(g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2],
    });
    const reads = named ? "reads 1 of 3" : "reads 3 of 3";
    return captioned(
      [
        [centered(one), `Partitions: ${reads}`],
        [centered(three), `Shards: ${reads}`],
      ],
      { gap: 0.9 },
    );
  };
const scenes = [query(false), query(true)];

export function Split() {
  const [named, setNamed] = useState(true);
  return (
    <Picture
      scene={scenes[Number(named)]!}
      room={scenes}
      view="tilted"
      label={`One database with three partitions, and three databases with one shard each. The query ${named ? "names the key, so it reads one part of each" : "does not name the key, so it reads all three parts of each"}.`}
    >
      <Switch label="The query names the key" on={named} onChange={setNamed} />
    </Picture>
  );
}
