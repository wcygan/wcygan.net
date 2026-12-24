import { useState } from "react";
import {
  database,
  line,
  machine,
  move,
  note,
  onPhone,
  over,
  Picture,
  px,
  request,
  sidesAt,
  Slider,
  touch,
  union,
  type Scene,
} from "~/pieces";

const connections = 4;
const lookups = 3;
const pool =
  (slow: number): Scene =>
  () => {
    const phone = onPhone();
    const big = phone ? 2.8 : 2.4;
    const far = px(phone ? 204 : 340);
    const service = machine("Service", { w: big });
    const store = database("Database", { w: big, x: far });
    const deep = service.box[3] - service.box[1];
    const step = (deep * 0.84) / connections;
    const running = Math.min(lookups, connections - slow);
    const waiting = lookups - running;
    const wires = Array.from({ length: connections }, (_, i) => {
      const y = (i - (connections - 1) / 2) * step;
      const from = sidesAt(service, y)[1] + touch();
      const to = sidesAt(store, y)[0] - touch();
      // Nobody is at the same point of their work.
      const reached = from + (to - from) * [0.62, 0.3, 0.74, 0.46][i]!;
      const busy = i < slow;
      const wire = (x0: number, x1: number) =>
        line(
          [
            [x0, y],
            [x1, y],
          ],
          busy ? { paint: "follow", weight: 2 } : {},
        );
      if (!busy && i >= slow + running) return wire(from, to);
      const dot = request("", {
        id: busy ? `slow ${i}` : `lookup ${i - slow}`,
        paint: busy ? "follow" : "record",
        x: reached,
        y,
      });
      return union(
        wire(from, dot.box[0] - touch()),
        dot,
        wire(dot.box[2] + touch(), to),
      );
    });
    const next = -big / 2 - 0.62;
    const queue = Array.from({ length: waiting }, (_, i) =>
      request("", {
        id: `lookup ${running + i}`,
        paint: "record",
        x: next - i * 0.6,
      }),
    );
    // Room for everyone who may have to wait.
    const room = request("", { x: next - (lookups - 1) * 0.6, opacity: 0 });
    const wait = note("waiting", { quiet: true, align: "end" });
    const left = connections - slow;
    return over(
      union(
        room,
        service,
        store,
        ...wires,
        ...queue,
        ...(waiting ? [move(wait, next + 0.25, 0.25 + px(16))] : []),
      ),
      note(
        left
          ? `${left} ${left > 1 ? "connections are" : "connection is"} left for quick lookups`
          : "No connection is left, so quick lookups wait",
      ),
      14,
    );
  };
const scenes = Array.from({ length: connections + 1 }, (_, slow) => pool(slow));

export function Pool() {
  const [slow, setSlow] = useState(connections);
  return (
    <Picture
      scene={scenes[slow]!}
      room={scenes}
      label={
        slow === connections
          ? "Slow queries hold all four connections to the database, so three quick lookups wait in the service."
          : `Slow queries hold ${slow} of four connections to the database, so quick lookups can use the others.`
      }
    >
      <Slider
        label="Slow queries running"
        value={slow}
        min={0}
        max={connections}
        onChange={setSlow}
      />
    </Picture>
  );
}
