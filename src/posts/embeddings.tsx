import { Choice } from "~/pieces";
import { between } from "~/pieces/nodes";
import { Screen } from "~/pieces/screen";
import {
  pathOf,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/**
 * Six saved sentences and three searches, as EmbeddingGemma sees them. The numbers
 * were measured with an 8-bit copy of its 300M model. A score is the cosine
 * similarity of all 768 numbers. A place on the map is what is left of them in two:
 * the first two principal components of the six sentences, which keep about half of
 * the differences between them.
 */
const saved = [
  { says: "a tiny puppy", at: [-0.225, 0.446] },
  { says: "a sleeping cat", at: [-0.223, 0.373] },
  { says: "a cup of tea", at: [-0.253, -0.284] },
  { says: "a milky latte", at: [-0.316, -0.455] },
  { says: "the morning train", at: [0.354, -0.07] },
  { says: "a bus downtown", at: [0.662, -0.011] },
] as const satisfies readonly { says: string; at: Point }[];

interface Search {
  says: string;
  /** The first three of its 768 numbers. */
  starts: readonly number[];
  at: Point;
  /** One for each saved sentence, in the same order. */
  scores: readonly number[];
  /** What the red box is around in the end, beside the search itself. */
  near: readonly number[];
  answer: string;
}
const searches: readonly Search[] = [
  {
    says: "a purring pet",
    starts: [-0.154, 0.042, 0.065],
    at: [-0.119, 0.274],
    scores: [0.42, 0.47, 0.23, 0.26, 0.22, 0.16],
    near: [0, 1],
    answer:
      "“A purring pet” lands beside the cat and the puppy. The cat is closest.",
  },
  {
    says: "a warm drink",
    starts: [-0.097, 0.058, -0.014],
    at: [-0.166, -0.32],
    scores: [0.22, 0.26, 0.55, 0.52, 0.25, 0.19],
    near: [2, 3],
    answer:
      "“A warm drink” lands beside the tea and the latte. The tea is closest.",
  },
  {
    says: "my tax return",
    starts: [-0.168, 0.005, 0.017],
    at: [0.105, 0.013],
    scores: [0.08, 0.11, 0.16, 0.06, 0.17, 0.11],
    near: [4],
    answer:
      "Something is always closest. For “my tax return” it is the train, with only 0.17.",
  },
];
/** The saved sentences, from the lowest score to the highest. */
const ranked = ({ scores }: Search) =>
  scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]!);

type Place = "sql" | "search" | "found";
interface State extends Live<Place> {
  search: number;
  /** The query appears at its measured position on the map. */
  shown: boolean;
  /** How many sentences have a score. The closest one gets it last. */
  scored: number;
}

const typed = ({ says }: Search) => `model.encode_query("${says}")`;
const printed = ({ starts }: Search) =>
  `[${starts.map((n) => n.toFixed(3)).join(", ")}, … 765 more]`;

const fresh = (search: number): State => ({
  search,
  shown: false,
  scored: 0,
  lines: [">>> "],
  flights: [],
  busy: false,
  focus: null,
  says: "Each dot is a saved sentence. A model turned it into 768 numbers.",
});
const done: State = {
  ...fresh(0),
  shown: true,
  scored: saved.length,
  lines: [`>>> ${typed(searches[0]!)}`, printed(searches[0]!)],
  focus: "found",
  says: searches[0]!.answer,
};

function useMap() {
  const { state, set, run, stop } = useServer<Place, State>(done);

  const find = (search: number) =>
    run(async ({ type, print, look, pause }) => {
      const one = searches[search]!;
      set({ ...fresh(search), busy: true });
      await pause(2200);
      set({ says: "A search goes through the same model.", lines: [] });
      await type(typed(one), ">>> ");
      await pause(500);
      print(printed(one));
      await look("sql", "It becomes 768 numbers too.", 2200);
      set({ shown: true });
      await look("search", "Here’s where the query lands on the map.", 2100);
      set({
        focus: null,
        says: "Each score uses all 768 numbers.",
      });
      for (let scored = 1; scored <= saved.length; scored++) {
        set({ scored });
        await pause(740);
      }
      await pause(700);
      await look("found", one.answer, 0);
    });

  const again = () => {
    stop();
    set(fresh(0));
  };
  return { state, find, again, play: () => void find(0), stop };
}

/** On which side of its dot a sentence stands. */
type Side = "left" | "right" | "above" | "below";
interface Layout {
  width: number;
  height: number;
  /** The middle of the map, and how many pixels one unit is, both ways. */
  middle: Point;
  scale: number;
  small: boolean;
  /** One for each saved sentence. */
  sides: readonly Side[];
}
const wide: Layout = {
  width: 644,
  height: 346,
  middle: [272, 188],
  scale: 282,
  small: false,
  sides: ["left", "left", "left", "left", "below", "right"],
};
const narrow: Layout = {
  width: 342,
  height: 364,
  middle: [119, 196],
  scale: 304,
  small: true,
  sides: ["right", "right", "above", "right", "below", "above"],
};
const placeOf = ({ middle, scale }: Layout, [x, y]: Point): Point => [
  middle[0] + x * scale,
  middle[1] - y * scale,
];

/** A sentence beside its dot, with room for a score at the far end. */
interface Label {
  dot: Point;
  /** Where its first letter stands. */
  at: Point;
  /** Where the score stands. */
  score: Point;
  box: Box;
}
function labelOf(
  l: Layout,
  place: Point,
  text: string,
  side: Side,
  scored: boolean,
): Label {
  const dot = placeOf(l, place);
  const long = text.length * (l.small ? 7.2 : 7.8);
  const room = scored ? 43 : 0;
  const w = long + room;
  // Above a dot near the edge there is only room to its left.
  const last = l.width - 12 - w;
  const pushed = side === "above" && dot[0] - 6 > last;
  // The sentence ends at its dot, so the score comes first.
  const ends = side === "left" || side === "below" || pushed;
  const [x, y] = {
    left: [dot[0] - 12 - w, dot[1] + 4],
    right: [dot[0] + 12, dot[1] + 4],
    above: [pushed ? last : dot[0] - 6, dot[1] - 13],
    below: [dot[0] + 12 - w, dot[1] + 26],
  }[side] as [number, number];
  const [top, bottom] = [
    Math.min(dot[1] - 6, y - 12),
    Math.max(dot[1] + 6, y + 5),
  ];
  const from = Math.min(dot[0] - 5, x);
  return {
    dot,
    at: [ends ? x + room : x, y],
    score: [ends ? x : x + long + 14, y],
    box: {
      x: from,
      y: top,
      w: Math.max(dot[0] + 5, x + w) - from,
      h: bottom - top,
    },
  };
}
/** A box around them all, with some room beside the letters. */
const around = (boxes: readonly Box[]): Box => {
  const x = Math.min(...boxes.map((box) => box.x)) - 5;
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((box) => box.x + box.w)) + 5 - x,
    h: Math.max(...boxes.map((box) => box.y + box.h)) - y,
  };
};
function Pictured({ l, state }: { l: Layout; state: State }) {
  const { shown, scored, focus } = state;
  const search = searches[state.search]!;
  const labels = saved.map(({ says, at }, i) =>
    labelOf(l, at, says, l.sides[i]!, true),
  );
  const asked = labelOf(
    l,
    search.at,
    search.says,
    search.near.length > 1 ? "right" : "left",
    false,
  );
  const order = ranked(search);
  const closest = order.at(-1)!;
  const best = labels[closest]!;
  const all = scored === saved.length;
  const current = order[scored - 1];
  // A wandering line suggests a distance the projection cannot measure. Only
  // connect the winning pair. The weak match calls attention to its score.
  const found =
    search.near.length > 1
      ? around([...search.near.map((i) => labels[i]!.box), asked.box])
      : { x: best.score[0] - 1, y: best.score[1] - 11, w: 31, h: 15 };
  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
        title="Saved sentences"
        note={scored > 0 ? "cosine similarity" : undefined}
      />
      {all && (
        <path className="lit" d={pathOf(between(asked.dot, best.dot, 7, 5))} />
      )}
      {shown && (
        <circle className="grain" cx={asked.dot[0]} cy={asked.dot[1]} r={7} />
      )}
      {saved.map(({ says }, i) => {
        const { dot, at, score } = labels[i]!;
        return (
          <g key={says}>
            <circle
              className="mark"
              cx={dot[0]}
              cy={dot[1]}
              r={!all && i === current ? 6 : 5}
            />
            <g className="row" data-small={l.small || undefined}>
              <text x={at[0]} y={at[1]} data-clear>
                {says}
              </text>
            </g>
            {order.indexOf(i) < scored && (
              <text
                className="tick"
                data-hot={i === current || undefined}
                data-clear
                x={score[0]}
                y={score[1]}
              >
                {search.scores[i]!.toFixed(2)}
              </text>
            )}
          </g>
        );
      })}
      {shown && (
        <text
          className="tick"
          data-hot
          data-clear
          x={asked.at[0]}
          y={asked.at[1]}
        >
          {search.says}
        </text>
      )}
      <Spots
        key={state.search}
        focus={focus}
        boxes={{ search: around([asked.box]), found }}
      />
    </>
  );
}

/** A map of saved sentences, and where a search lands on it. */
export function Near() {
  const { find, ...live } = useMap();
  const search = searches[live.state.search]!;
  const first = ranked(search).at(-1)!;
  return (
    <Stage<Place, State, Layout>
      label={`The model encodes “${search.says}” as 768 numbers. Of the six saved sentences, “${saved[first]!.says}” has the highest cosine similarity, ${search.scores[first]!.toFixed(2)}. ${ranked(
        search,
      )
        .reverse()
        .slice(1)
        .map((i) => saved[i]!.says + " " + search.scores[i]!.toFixed(2))
        .join(", ")}.`}
      live={live}
      layouts={{ wide, narrow }}
      rows={2}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Choice
        label="Search for"
        value={live.state.search}
        options={searches.map(({ says }, value) => ({ value, label: says }))}
        onChange={(search) => void find(search)}
      />
    </Stage>
  );
}
