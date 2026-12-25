import { Choice } from "~/pieces";
import { Screen } from "~/pieces/screen";
import {
  placeOn,
  Spot,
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
  /** How far the search is on its way from the terminal to its place. */
  way: number;
  /** How many sentences have a score. The closest one gets it last. */
  scored: number;
}

const typed = ({ says }: Search) => `model.encode_query("${says}")`;
const printed = ({ starts }: Search) =>
  `[${starts.map((n) => n.toFixed(3)).join(", ")}, … 765 more]`;

const fresh = (search: number): State => ({
  search,
  way: 0,
  scored: 0,
  lines: [">>> "],
  flights: [],
  busy: false,
  focus: null,
  says: "Each dot is a saved sentence. A model turned it into 768 numbers.",
});
const done: State = {
  ...fresh(0),
  way: 1,
  scored: saved.length,
  lines: [`>>> ${typed(searches[0]!)}`, printed(searches[0]!)],
  focus: "found",
  says: searches[0]!.answer,
};

function useMap() {
  const { state, set, run, stop } = useServer<Place, State>(done);

  const find = (search: number) =>
    run(async ({ type, print, look, pause, over }) => {
      const one = searches[search]!;
      set(fresh(search));
      await pause(2200);
      set({ says: "A search goes through the same model.", lines: [] });
      await type(typed(one), ">>> ");
      await pause(500);
      print(printed(one));
      await look("sql", "It becomes 768 numbers too.", 2200);
      set({ focus: null, says: "They give the search its own place." });
      await over(1900, (at) => set({ way: at }));
      await look("search", "They give the search its own place.", 1300);
      set({
        focus: null,
        says: "Each saved sentence gets a score for how close it is.",
      });
      for (let scored = 1; scored <= saved.length; scored++) {
        set({ scored });
        await pause(550);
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
  /** Where the search comes in from the terminal. */
  enter: Point;
  small: boolean;
  /** One for each saved sentence. */
  sides: readonly Side[];
}
const wide: Layout = {
  width: 644,
  height: 314,
  middle: [258, 172],
  scale: 260,
  enter: [334, 8],
  small: false,
  sides: ["left", "left", "left", "left", "below", "right"],
};
const narrow: Layout = {
  width: 342,
  height: 316,
  middle: [109, 173],
  scale: 262,
  enter: [184, 8],
  small: true,
  sides: ["right", "right", "above", "right", "below", "above"],
};
const placeOf = ({ middle, scale }: Layout, [x, y]: Point): Point => [
  middle[0] + x * scale,
  middle[1] - y * scale,
];

/** A sentence beside its dot, with room for a score behind it. */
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
  const w = long + (scored ? 38 : 0);
  const [x, y] = {
    left: [dot[0] - 12 - w, dot[1] + 4],
    right: [dot[0] + 12, dot[1] + 4],
    above: [Math.min(dot[0] - 6, l.width - 12 - w), dot[1] - 11],
    below: [dot[0] + 12 - w, dot[1] + 21],
  }[side] as [number, number];
  const [top, bottom] = [
    Math.min(dot[1] - 5, y - 10),
    Math.max(dot[1] + 5, y + 4),
  ];
  const from = Math.min(dot[0] - 5, x);
  return {
    dot,
    at: [x, y],
    score: [x + long + 9, y],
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
const between = ([x, y]: Point, [toX, toY]: Point) =>
  `M${x} ${y}L${toX} ${toY}`;

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { way, scored, focus } = state;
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
  /** The one that is compared now. In the end that is the closest one. */
  const compared = scored > 0 ? labels[order[scored - 1]!]! : null;
  const all = scored === saved.length;
  // Down first and then to its side, where no sentence is in the way.
  const [x, y] = placeOn(
    [l.enter, [l.enter[0], asked.dot[1]], asked.dot],
    way * way * (3 - 2 * way),
  );
  const spots: Record<Place, Box | null> = {
    // The terminal is above the map, and has its own red box.
    sql: null,
    search: around([asked.box]),
    found: around([
      ...search.near.map((i) => labels[i]!.box),
      ...(search.near.length > 1 ? [asked.box] : []),
    ]),
  };
  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
        title="Saved sentences"
        note={scored > 0 ? "score: cosine similarity" : undefined}
      />
      {compared && (
        <path
          className={all ? "lit" : "wire"}
          d={between(asked.dot, compared.dot)}
        />
      )}
      {way > 0 && <circle className="grain" cx={x} cy={y} r={7} />}
      {saved.map(({ says }, i) => {
        const { dot, at, score } = labels[i]!;
        return (
          <g key={says}>
            <circle className="mark" cx={dot[0]} cy={dot[1]} r={5} />
            <g className="row" data-small={l.small || undefined}>
              <text x={at[0]} y={at[1]} data-clear>
                {says}
              </text>
            </g>
            {order.indexOf(i) < scored && (
              <text
                className="tick"
                data-hot={(all && i === closest) || undefined}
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
      {way === 1 && (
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
      <Spot box={focus && spots[focus]} />
    </>
  );
}

/** A map of saved sentences, and where a search lands on it. */
export function Near() {
  const { find, ...live } = useMap();
  return (
    <Stage<Place, State, Layout>
      label="A terminal turns the search “a purring pet” into 768 numbers. On a map of six saved sentences it lands beside “a sleeping cat”, with a score of 0.47, and “a tiny puppy”, with 0.42. The other four, about drinks and transport, score 0.26 or less."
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
