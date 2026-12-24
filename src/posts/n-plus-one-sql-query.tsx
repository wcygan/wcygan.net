import {
  column,
  line,
  move,
  note,
  onPhone,
  over,
  Picture,
  px,
  scale,
  touch,
  union,
  type Point,
  type Scene,
} from "~/pieces";
import type { Paint } from "~/pieces/tokens";

const rows = 10;
/** Milliseconds: one small trip, and one trip for all the rows. */
const [small, large] = [25, 35];

/** A line that goes from the app to the database and back, once for each trip. */
function trips(count: number, takes: number, paint: Paint) {
  const phone = onPhone();
  const at = scale(0, rows * small, px(phone ? 268 : 540));
  const deep = px(phone ? 46 : 56);
  const [app, database] = [touch(), deep - touch()];
  const turns = Array.from(
    { length: count * 2 + 1 },
    (_, i): Point => [at((takes * i) / (count * 2)), i % 2 ? database : app],
  );
  const sides = ["app", "database"].map((name, i) =>
    union(
      line(
        [
          [0, i * deep],
          [at(rows * small), i * deep],
        ],
        { weight: 1, opacity: 0.6 },
      ),
      move(note(name, { quiet: true, align: "end" }), -px(12), i * deep),
    ),
  );
  return union(
    ...sides,
    line(turns, { arrow: true, round: 0, paint, weight: 2 }),
  );
}
const race =
  (done: number): Scene =>
  () =>
    column(
      [
        over(
          trips(done, done * small, "machine"),
          note(`One by one: ${done} of ${rows} rows, ${done * small} ms`),
          10,
        ),
        over(
          trips(1, large, "follow"),
          note(`All at once: ${rows} of ${rows} rows, ${large} ms`, {
            paint: "follow",
          }),
          10,
        ),
      ],
      { gap: 0.6 },
    );
const scenes = [2, 4, 6, 8, 10].map(race);

export const Trips = () => (
  <Picture
    scene={scenes}
    label="Asking for ten rows one by one takes ten trips to the database and 250 milliseconds. Asking for all ten at once takes one trip and 35 milliseconds."
  />
);
