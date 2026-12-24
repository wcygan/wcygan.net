import {
  column,
  line,
  list,
  move,
  note,
  onPhone,
  over,
  Picture,
  px,
  reach,
  request,
  ring,
  touch,
  union,
  type Scene,
} from "~/pieces";

const trusted = [12, 7, 31, 4, 18];
const wrong = { at: 2, value: 13 };

type Step = "differs" | "sent" | "repaired";
const repair =
  (step: Step): Scene =>
  () => {
    const hot = { paint: "follow" } as const;
    const rows = (name: string, values: readonly number[], marked: boolean) =>
      list(
        values.map((value, i) => ({
          text: String(value),
          id: `${name} ${i}`,
          ...(marked && i === wrong.at ? hot : {}),
        })),
        { id: name },
      );
    const both = column(
      [
        over(rows("copy", trusted, true), note("Data you trust")),
        over(
          rows(
            "live",
            step === "repaired"
              ? trusted
              : trusted.map((v, i) => (i === wrong.at ? wrong.value : v)),
            true,
          ),
          note("Live database"),
        ),
      ],
      { gap: 1.3 },
    );
    const one = reach(both, `copy ${wrong.at}`);
    const x = (one[0] + one[2]) / 2;
    const [y0, y1] = [reach(both, "copy")[3], reach(both, "live")[1]];
    const says = {
      differs: "One record differs",
      sent: onPhone() ? "Send its repair" : "Send a repair for that record",
      repaired: "Both match again",
    }[step];
    const way = (from: number, to: number, arrow: boolean) =>
      line(
        [
          [x, from + touch()],
          [x, to - touch()],
        ],
        { arrow, ...hot },
      );
    const sent = move(
      request("", { id: "repair", ...hot, w: 0.4 }),
      x,
      (y0 + y1) / 2,
    );
    return over(
      union(
        both,
        ...(step === "sent"
          ? [way(y0, sent.box[1], false), sent, way(sent.box[3], y1, true)]
          : []),
        ...(step === "repaired" ? [way(y0, y1, true)] : []),
      ),
      note(says),
      16,
    );
  };
const repairs = (["differs", "sent", "repaired"] as const).map(repair);
export const Repair = () => (
  <Picture
    scene={repairs}
    label="Two copies of five records. The third one is 31 in the data you trust and 13 in the live database, so only that record is repaired."
  />
);

const loop: Scene = () =>
  ring([
    { words: ["Airflow and Trino", "find what differs"] },
    { words: ["Kafka carries", "the repairs"] },
    { words: ["Flink repairs", "MySQL"], paint: "follow" },
    { words: ["Debezium copies", "the changes back"] },
  ]);
export const Loop = () => (
  <Picture
    scene={loop}
    label="A loop of four steps. Airflow and Trino find what differs. Kafka carries the repairs. Flink repairs MySQL. Debezium copies the changes back."
  />
);
