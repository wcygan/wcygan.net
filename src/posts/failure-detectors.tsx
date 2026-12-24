import { useState } from "react";
import {
  axis,
  bracket,
  column,
  cut,
  gone,
  heart,
  move,
  note,
  onPhone,
  Picture,
  px,
  scale,
  Slider,
  union,
  type Scene,
} from "~/pieces";

/** When heartbeats arrive, in milliseconds. The third is late, and none follow the last. */
const beats = [0, 100, 300, 400] as const;
/** When a machine that waits this long gives up, and whether it was wrong. */
function givesUp(limit: number) {
  const late = beats.findIndex((t, i) => i > 0 && t - beats[i - 1]! > limit);
  const heard = late < 0 ? beats[beats.length - 1]! : beats[late - 1]!;
  return { heard, at: heard + limit, wrong: late > 0 };
}
const waiting =
  (limit: number): Scene =>
  () => {
    const phone = onPhone();
    const at = scale(0, 800, px(phone ? 288 : 580));
    const w = px(phone ? 28 : 40);
    const edge = w / 2 + 0.24;
    const end = givesUp(limit);
    // Where a heartbeat should have been.
    const empty = [200, 500, 600, 700].filter((t) => t < end.at - 30);
    return column(
      [
        note(
          end.wrong
            ? "A false alarm: the next heartbeat was only late"
            : `Noticed ${limit} ms after the last heartbeat`,
        ),
        union(
          ...beats.map((t) => move(heart({ w }), at(t), 0)),
          ...empty.map((t) => move(heart({ ...gone, w }), at(t), 0)),
          bracket(at(end.heard), at(end.at), -edge, `${limit} ms`, {
            above: true,
            id: "wait",
          }),
          cut(at(end.at), -edge, edge, undefined, { id: "end" }),
          move(
            axis(at, [0, 200, 400, 600, 800], (t) =>
              t === 800 ? "800 ms" : String(t),
            ),
            0,
            edge,
          ),
        ),
      ],
      { gap: 0.3 },
    );
  };
const limits = [150, 200, 250, 300, 350, 400];
const scenes: readonly Scene[] = limits.map(waiting);

export function Timeout() {
  const [limit, setLimit] = useState(300);
  return (
    <Picture
      scene={scenes[limits.indexOf(limit)]!}
      room={scenes}
      label={
        givesUp(limit).wrong
          ? `Waiting ${limit} milliseconds raises a false alarm: one heartbeat was only late.`
          : `Waiting ${limit} milliseconds notices the crash ${limit} milliseconds after the last heartbeat.`
      }
    >
      <Slider
        label="Wait before suspecting it"
        value={limit}
        min={limits[0]!}
        max={limits[limits.length - 1]!}
        step={50}
        write={(v) => `${v} ms`}
        onChange={setLimit}
      />
    </Picture>
  );
}
