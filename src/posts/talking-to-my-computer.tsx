import { Button, Switch } from "~/pieces";
import { around, Playhead, Screen, Typed } from "~/pieces/screen";
import {
  Ground,
  middle,
  Packet,
  pathOf,
  rect,
  Spot,
  Stage,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

/**
 * An example. The Mac's own voice says “Spoken, not typed.”, and this is how
 * loud it is, from 0 to 9, every hundredth of a second.
 */
const sound = [
  ..."0000222332231000002478778777532100003166765555422222222221000000000000000002333335577788878663100000024312245789987766544432210000000002332110000",
].map(Number);
/** What is said, and the hundredth at which it begins. */
const words = [
  ["“Spoken,", 4],
  ["not", 74],
  ["typed.”", 99],
] as const;
/** In the pause after the first word. */
const early = 66 / sound.length;

type Place = "key" | "sound" | "whisper" | "text";
interface State extends Live<Place> {
  recording: boolean;
  /** How much is said so far, and how much of it is recorded, from 0 to 1. */
  said: number;
  kept: number;
  /** How far it is on its way: Handy has it, then Whisper, then the text field. */
  far: number;
  /** What appeared at the cursor. */
  text: string;
  /** Whether the recording stops after the first word. */
  short: boolean;
}
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  recording: false,
  said: 1,
  kept: 1,
  far: 3,
  text: "Spoken, not typed.",
  short: false,
  focus: "text",
  says: "Nothing appears while you speak. The text comes when the recording stops.",
};
const fresh: State = {
  ...done,
  said: 0,
  kept: 0,
  far: 0,
  text: "",
  says: "The cursor is in a text field.",
};

function useVoice() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const speak = async ({ look, over, pause, send }: Tools<Place>) => {
    const { short } = now.current;
    const end = short ? early : 1;
    const slowly = 4200;
    set({
      flights: [],
      said: 0,
      kept: 0,
      far: 1,
      text: "",
      recording: true,
    });
    await look("key", "The right option key starts the recording.", 1800);
    await look(
      "sound",
      "Handy records what you say. No text appears yet.",
      400,
    );
    await over(end * slowly, (at) => set({ said: at * end, kept: at * end }));
    await pause(400);
    set({ recording: false });
    if (short) {
      await look(
        "sound",
        "The recording stops early, and misses the rest.",
        700,
      );
      await over((1 - end) * slowly, (at) =>
        set({ said: end + at * (1 - end) }),
      );
      await pause(600);
      set({ says: "Whisper gets only what was recorded." });
    } else
      await look(
        "sound",
        "The recording stops, and Whisper gets the sound.",
        700,
      );
    await send("sound", "whisper", "sound", { ms: 1700 });
    set({ far: 2 });
    await look("whisper", "Whisper turns the sound into text.", 1500);
    await send("whisper", "text", "text", { ms: 1200 });
    set({ far: 3, text: short ? "Spoken." : done.text });
    await look(
      "text",
      short ? "Only what was said before the stop is in the text." : done.says,
      0,
    );
  };
  return {
    state,
    speak: () => void run(speak),
    turn: (short: boolean) => {
      set({ short });
      void run(speak);
    },
    again: () => {
      stop();
      set(fresh);
    },
    play: () =>
      void run(async (tools) => {
        await tools.look("text", fresh.says, 1300);
        await speak(tools);
      }),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  /** The keys are measured in units, from the right end of their row. */
  keys: { right: number; unit: number; gap: number; y: number; h: number };
  sound: Box;
  whisper: Box;
  field: Box;
  /** From the sound to Whisper, and on to the text. */
  ways: Record<"sound" | "whisper", readonly Point[]>;
}
const wide: Layout = {
  width: 644,
  height: 294,
  keys: { right: 635, unit: 61, gap: 6, y: 34, h: 55 },
  sound: { x: 12, y: 112, w: 620, h: 100 },
  whisper: { x: 12, y: 236, w: 150, h: 46 },
  field: { x: 204, y: 236, w: 428, h: 46 },
  ways: {
    sound: [
      [87, 212],
      [87, 259],
    ],
    whisper: [
      [87, 259],
      [290, 259],
    ],
  },
};
const narrow: Layout = {
  width: 342,
  height: 311,
  keys: { right: 334.5, unit: 57.5, gap: 5, y: 32, h: 51 },
  sound: { x: 10, y: 101, w: 322, h: 96 },
  whisper: { x: 26, y: 213, w: 110, h: 30 },
  field: { x: 10, y: 259, w: 322, h: 42 },
  ways: {
    sound: [
      [81, 197],
      [81, 228],
    ],
    whisper: [
      [81, 228],
      [81, 280],
    ],
  },
};

const option = "M0 1.5h4l5 8.5h4.5M8.5 1.5h5";
const command =
  "M4 4h4v4H4zV2.5A1.5 1.5 0 1 0 2.5 4zM8 4h1.5A1.5 1.5 0 1 0 8 2.5zM8 8v1.5A1.5 1.5 0 1 0 9.5 8zM4 8H2.5A1.5 1.5 0 1 0 4 9.5z";
/** The end of the bottom row on a MacBook, from the arrows to the space bar. */
const keys: readonly {
  from: number;
  to: number;
  name?: string;
  sign?: string;
  /** An arrow is half as tall, and points this way, in degrees. */
  turn?: number;
}[] = [
  { from: 0, to: 1, turn: 0 },
  { from: 1, to: 2, turn: -90 },
  { from: 1, to: 2, turn: 90 },
  { from: 2, to: 3, turn: 180 },
  { from: 3, to: 4, name: "option", sign: option },
  { from: 4, to: 5.25, name: "command", sign: command },
  { from: 5.25, to: 10.25 },
];
const keyBox = (
  { keys: { right, unit, gap, y, h } }: Layout,
  { from, to, turn }: (typeof keys)[number],
): Box => {
  const half = turn === undefined ? h : (h - 3) / 2;
  return {
    x: right - to * unit + gap / 2,
    y: turn === undefined || turn === -90 ? y : y + h - half,
    w: (to - from) * unit - gap,
    h: half,
  };
};
const right = keys.find(({ name }) => name === "option")!;

/** The one that starts the recording is orange. Later, only its edge is. */
function Keys({ l, state }: { l: Layout; state: State }) {
  return keys.map((key) => {
    const box = keyBox(l, key);
    const pressed = key === right && state.recording;
    const ink = pressed ? "#21201c" : "#d8d5cb";
    // The space bar goes on beyond a narrow picture.
    const x = Math.max(box.x, 0);
    const w = box.x + box.w - x;
    const round = box.x < 0 ? 0 : 7;
    const shape = `M${x + round} ${box.y}h${w - round - 7}a7 7 0 0 1 7 7v${box.h - 14}a7 7 0 0 1-7 7h${7 + round - w}a${round} ${round} 0 0 1-${round}-${round}v${2 * round - box.h}a${round} ${round} 0 0 1 ${round}-${round}z`;
    return (
      <g key={`${key.from} ${key.turn}`}>
        <path
          d={shape}
          fill={pressed ? "var(--pieces-follow)" : "#1b1b19"}
          stroke={
            key === right && state.far ? "var(--pieces-follow)" : undefined
          }
          strokeWidth={2.5}
        />
        {key.sign && (
          <path
            d={key.sign}
            transform={`translate(${box.x + 7} ${box.y + 8})`}
            fill="none"
            stroke={ink}
            strokeWidth={1.2}
          />
        )}
        {key.name && (
          <text x={box.x + 6} y={box.y + box.h - 9} fontSize={12} fill={ink}>
            {key.name}
          </text>
        )}
        {key.turn !== undefined && (
          <path
            d="M-2.5-4L3.5 0L-2.5 4z"
            transform={`translate(${middle(box)} ${box.y + box.h / 2}) rotate(${key.turn})`}
            fill={ink}
          />
        )}
      </g>
    );
  });
}

/** The sound, as Handy records it. What comes after the stop is gray. */
function Sound({ box, state }: { box: Box; state: State }) {
  const { said, kept, recording } = state;
  const [left, w] = [box.x + 16, box.w - 32];
  // A narrow picture has room for every second one.
  const every = w < 400 ? 2 : 1;
  const [y, tall] = [box.y + box.h / 2 + 3, box.h * 0.2];
  const bars = (from: number, to: number) =>
    Array.from({ length: Math.ceil(sound.length / every) }, (_, i) => {
      const at = ((i + 0.5) * every) / sound.length;
      const loud = Math.max(...sound.slice(i * every, (i + 1) * every));
      const h = Math.max((loud / 9) * tall, 1);
      return at > from && at <= to
        ? `M${(left + at * w).toFixed(1)} ${(y - h).toFixed(1)}v${(2 * h).toFixed(1)}`
        : "";
    }).join("");
  return (
    <>
      <Screen box={box} title="Handy" />
      <text
        className="aside"
        data-hot={recording || undefined}
        x={box.x + box.w - 16}
        y={box.y + 26}
        textAnchor="end"
      >
        {recording ? "recording" : kept ? "stopped" : "ready"}
      </text>
      <path className="rule" d={`M${left} ${y}h${w}`} />
      <path d={bars(0, kept)} stroke="var(--pieces-follow)" strokeWidth={2.4} />
      <path d={bars(kept, said)} stroke="#8b8982" strokeWidth={2.4} />
      {(recording || kept > 0) && (
        <Playhead x={left + kept * w} y={y - tall - 3} h={2 * tall + 6} />
      )}
      {words.map(
        ([word, at]) =>
          said * sound.length > at && (
            <text
              key={word}
              className="aside"
              x={left + (at / sound.length) * w}
              y={box.y + box.h - 12}
            >
              {word}
            </text>
          ),
      )}
    </>
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { far, text, flights, focus } = state;
  const { whisper, field } = l;
  const key = keyBox(l, right);
  const down: Point[] = [
    [middle(key), key.y + key.h],
    [middle(key), l.sound.y],
  ];
  const written = { x: field.x + 16, y: field.y + field.h / 2 + 5 };
  const spots: Record<Place, Box> = {
    // On its edge, so it stays clear of the name beside it.
    key: { x: key.x + 3, y: key.y + 3, w: key.w - 6, h: key.h - 6 },
    sound: l.sound,
    whisper,
    text: around(written, 0, text.length + 1.5),
  };
  const trips = flights.map(({ from, text, at }) => ({
    points: l.ways[from as keyof Layout["ways"]],
    text,
    at,
  }));
  return (
    <>
      <Ground
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
        name="Your computer"
      />
      {[down, l.ways.sound, l.ways.whisper].map((way, i) => (
        <g key={pathOf(way)}>
          <path className="wire" d={pathOf(way)} />
          {i < far && <Trail points={way} at={1} />}
        </g>
      ))}
      {trips.map(({ text, points, at }) => (
        <Trail key={text} {...{ points, at }} />
      ))}
      <Keys l={l} state={state} />
      <Sound box={l.sound} state={state} />
      <rect
        className="lid"
        data-hot={(far === 2 && focus === "whisper") || undefined}
        {...rect(whisper)}
        rx={6}
      />
      <text
        className="etched"
        x={middle(whisper)}
        y={whisper.y + whisper.h / 2 + 4}
      >
        Whisper
      </text>
      <rect className="glass" {...rect(field)} rx={14} />
      <Typed {...written} lines={[{ words: [{ text, hot: true }] }]} />
      <text
        className="aside"
        x={field.x + field.w - 16}
        y={written.y}
        textAnchor="end"
      >
        any text field
      </text>

      <Spot box={focus && spots[focus]} />
      {trips.map((trip) => (
        <Packet key={trip.text} {...trip} w={60} />
      ))}
    </>
  );
}

/** A sentence that is spoken, and the text that it turns into. */
export function Voice() {
  const { speak, turn, ...live } = useVoice();
  const { busy, short } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A computer with the right option key, the sound that Handy records, Whisper, and a text field where the text appears"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button replays working={busy} onClick={speak}>
        Press right option
      </Button>
      <Switch label="Stop early" on={short} onChange={turn} />
    </Stage>
  );
}
