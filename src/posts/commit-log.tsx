import {
  bracket,
  database,
  gone,
  line,
  move,
  note,
  onPhone,
  Picture,
  place,
  px,
  reach,
  row,
  sheet,
  touch,
  union,
  type Scene,
} from "~/pieces";

const entries = [1, 2, 3, 4, 5, 6];
/** Everything up to this one had already reached the data file. */
const flushed = 3;

type Moment = "working" | "crashed" | "replaying";
const moment =
  (now: Moment): Scene =>
  () => {
    const log = row(
      entries.map((n) =>
        sheet(String(n), {
          id: `entry ${n}`,
          ...(n > flushed ? { paint: "follow" } : {}),
        }),
      ),
      { gap: 0.16 },
    );
    const old = reach(log, "entry 1", `entry ${flushed}`);
    const recent = reach(log, `entry ${flushed + 1}`, "entry 6");
    const y = recent[3] + 0.32;
    const middle = (recent[0] + recent[2]) / 2;
    const store = place(
      database("DB", { id: "db", ...(now === "crashed" ? gone : {}) }),
      middle,
      y + 2.3,
    );
    const beside = (text: string | string[], quiet = false) => {
      const words = note(text, { quiet });
      return move(words, store.box[2] + px(12), store.mid[1] - words.mid[1]);
    };
    const phone = onPhone();
    const only = bracket(
      recent[0],
      recent[2],
      y,
      note("only in the log", { paint: "follow" }),
      { paint: "follow" },
    );
    return union(
      log,
      bracket(
        old[0],
        old[2],
        y,
        note(phone ? "in the data file" : "already in the data file", {
          quiet: true,
        }),
      ),
      only,
      store,
      ...(now === "replaying"
        ? [
            line(
              [
                [middle, only.box[3] + px(6)],
                [middle, store.box[1] - touch()],
              ],
              { arrow: true, paint: "follow" },
            ),
            beside(
              phone
                ? ["replays", "4 to 6"]
                : "starts again, and replays 4 to 6",
            ),
          ]
        : now === "crashed"
          ? [beside("crashed", true)]
          : []),
    );
  };
const scenes = (["working", "crashed", "replaying"] as const).map(moment);

export const Replay = () => (
  <Picture
    scene={scenes}
    label="Six changes in the log. The first three had reached the data file. The database crashed, so after it starts it replays the other three from the log."
  />
);
