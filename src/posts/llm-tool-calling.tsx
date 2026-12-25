import { Choice } from "~/pieces";
import { Bar, Screen } from "~/pieces/screen";
import {
  middle,
  rect,
  Spot,
  Stage,
  useServer,
  type Box,
  type Live,
} from "~/pieces/server";

/**
 * One question to a model that can ask for a folder. Time runs down. On the left
 * is everything your code sends, gets and does, and on the right is when the
 * model writes. The file names are from `tests/fixtures/llm-tool-calling`, and
 * “Blocked by user” is what Pi tells its model.
 */
const names = [
  "DemoReplayButton.tsx",
  "NPlusOneQueryDemos.tsx",
  "TableOfContents.tsx",
];

/** What is on the left, from top to bottom. */
type Block = "question" | "request" | "allow" | "read" | "result" | "answer";
/** What appears bit by bit, in this order. */
type Part =
  | "question"
  | "sent"
  | "request"
  | "allow"
  | "read"
  | "result"
  | "back"
  | "answer";
type Place = Block | "stopped";
interface State extends Live<Place> {
  allowed: boolean;
  /** How much there is of each part, from 0 to 1. */
  seen: Readonly<Record<Part, number>>;
}
const none: State["seen"] = {
  question: 0,
  sent: 0,
  request: 0,
  allow: 0,
  read: 0,
  result: 0,
  back: 0,
  answer: 0,
};
const all = Object.fromEntries(
  Object.keys(none).map((part) => [part, 1]),
) as State["seen"];

const fresh = (allowed: boolean): State => ({
  allowed,
  seen: none,
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "A model can only write text. It can’t open a folder.",
});
const done: State = {
  ...fresh(true),
  seen: all,
  focus: "result",
  says: "The model only asked. Your code read the folder and sent the names.",
};

function useConversation() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const ask = (allowed: boolean) =>
    run(async ({ look, pause, over }) => {
      const show = (part: Part, ms: number) =>
        over(ms, (at) => set({ seen: { ...now.current.seen, [part]: at } }));
      set(fresh(allowed));
      await pause(1300);
      set({ focus: "question", says: "Your code sends it a question." });
      await show("question", 1300);
      await show("sent", 900);
      await pause(500);

      set({
        focus: "request",
        says: "The model writes a request, and that is only text.",
      });
      await show("request", 2600);
      await pause(900);
      await look("stopped", "Then it stops, and waits for your code.", 1900);

      set({
        focus: "allow",
        says: `Your code decides what happens now. Here, it says ${allowed ? "yes" : "no"}.`,
      });
      await pause(900);
      await show("allow", 500);
      await pause(1300);
      if (allowed) {
        set({ focus: "read", says: "It reads the folder itself." });
        await show("read", 900);
        await pause(700);
      }
      set({
        focus: "result",
        says: allowed
          ? "There are three files in it."
          : "It doesn’t open the folder. The model gets only these words.",
      });
      await show("result", allowed ? 1500 : 600);
      await pause(allowed ? 900 : 1700);
      set({
        says: allowed
          ? "Your code sends the three names to the model."
          : "Even a no goes back to the model.",
      });
      await show("back", 1100);
      await pause(700);

      set({
        focus: "answer",
        says: allowed
          ? "Now the model can answer."
          : "Now the model can go on, without the names.",
      });
      await show("answer", 2500);
      await pause(1100);
      await look(
        "result",
        allowed
          ? done.says
          : "Your code said no, so the model never saw a file name.",
        0,
      );
    });

  const again = () => {
    stop();
    set(fresh(true));
  };
  return { state, ask, again, play: () => void ask(true), stop };
}

interface Layout {
  width: number;
  height: number;
  code: Box;
  model: Box;
  /** On a phone, the text is smaller and has shorter lines. */
  small: boolean;
  step: number;
  question: readonly string[];
  request: readonly string[];
  answers: Record<"yes" | "no", readonly string[]>;
}
const wide: Layout = {
  width: 644,
  height: 344,
  code: { x: 0, y: 0, w: 456, h: 344 },
  model: { x: 488, y: 0, w: 156, h: 344 },
  small: false,
  step: 21,
  question: ["What files are in src/components?"],
  request: [
    '{"name": "list_directory",',
    ' "arguments": {"path": "src/components"}}',
  ],
  answers: {
    yes: [
      "There are three files: a replay button, the N+1",
      "query demos and a table of contents.",
    ],
    no: ["I can’t tell you, because the request was blocked."],
  },
};
const narrow: Layout = {
  width: 342,
  height: 376,
  code: { x: 0, y: 0, w: 244, h: 376 },
  model: { x: 260, y: 0, w: 82, h: 376 },
  small: true,
  step: 19,
  question: ["What files are in", "src/components?"],
  request: [
    '{"name": "list_directory",',
    ' "arguments": {',
    '   "path": "src/components"}}',
  ],
  answers: {
    yes: [
      "There are three files: a",
      "replay button, the N+1 query",
      "demos and a table of contents.",
    ],
    no: ["I can’t tell you, because", "the request was blocked."],
  },
};

const bottom = (box: Box) => box.y + box.h;
/** The last line of a block. */
const lastOf = (l: Layout, box: Box): Box => ({
  ...box,
  y: bottom(box) - l.step,
  h: l.step,
});

/** Puts everything below each other. A no takes less time, so it ends higher. */
function blocksOf(l: Layout, allowed: boolean): Record<Block, Box> {
  const gap = l.small ? 16 : 18;
  let y = 44;
  const box = (lines: number, after = gap): Box => {
    const here = { x: 10, y, w: l.code.w - 20, h: lines * l.step };
    y += here.h + after;
    return here;
  };
  return {
    question: box(l.question.length),
    request: box(l.request.length),
    allow: box(1, 6),
    read: box(allowed ? 1 : 0, allowed ? 10 : 4),
    result: box(allowed ? names.length : 1),
    answer: box(l.answers[allowed ? "yes" : "no"].length),
  };
}

/** When the model writes, and when it is stopped. */
function modelOf(l: Layout, blocks: Record<Block, Box>) {
  const inset = l.small ? 8 : 14;
  const span = (top: number, end: number): Box => ({
    x: l.model.x + inset,
    y: top,
    w: l.model.w - 2 * inset,
    h: end - top,
  });
  const back = lastOf(l, blocks.result).y + 2;
  return {
    first: span(blocks.question.y, bottom(blocks.request)),
    stopped: span(blocks.allow.y - 4, back - 8),
    last: span(back, bottom(blocks.answer)),
  };
}

function Text({
  l,
  box,
  lines,
  at = 1,
  hot,
  dim,
}: {
  l: Layout;
  box: Box;
  lines: readonly string[];
  /** How much of it has been written. */
  at?: number;
  hot?: boolean;
  /** What your code does for itself. The model never sees it. */
  dim?: boolean;
}) {
  const size = l.small || dim ? 7.2 : 7.8;
  const total = lines.join("").length;
  const written = Math.round(at * total);
  const starts = lines.map((_, i) => lines.slice(0, i).join("").length);
  const line = starts.findLastIndex((start) => start <= written);
  const y = (i: number) => box.y + i * l.step + (l.small ? 13.5 : 15);
  return (
    <g
      className={dim ? undefined : "row"}
      data-small={l.small || undefined}
      data-hot={(hot && at > 0) || undefined}
    >
      {hot && at > 0 && (
        <rect {...rect({ ...box, y: box.y - 5, h: box.h + 10 })} rx={4} />
      )}
      {lines.map((text, i) => (
        <text
          key={text}
          className={dim ? "tick" : undefined}
          x={box.x + 7}
          y={y(i)}
        >
          {text
            .slice(0, Math.max(written - starts[i]!, 0))
            .replaceAll(" ", "\u00a0")}
        </text>
      ))}
      {at > 0 && at < 1 && (
        <rect
          className="cursor"
          x={box.x + 8 + (written - starts[line]!) * size}
          y={y(line) - (l.small ? 10.5 : 12)}
          width={size}
          height={l.small ? 13 : 15}
        />
      )}
    </g>
  );
}

/** What goes from one side to the other. */
function Arrow({
  from,
  to,
  y,
  at,
  hot,
}: {
  from: number;
  to: number;
  y: number;
  at: number;
  hot?: boolean;
}) {
  if (!at) return null;
  const way = Math.sign(to - from);
  const tip = from + (to - from) * at;
  return (
    <path
      className={hot ? "lit" : "wire"}
      d={`M${from} ${y}H${tip}M${tip - 7 * way} ${y - 5}L${tip} ${y}l${-7 * way} 5`}
    />
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { seen, allowed, focus } = state;
  const { small } = l;
  const blocks = blocksOf(l, allowed);
  const model = modelOf(l, blocks);
  const answer = l.answers[allowed ? "yes" : "no"];
  const found = allowed ? names : ["Blocked by user"];
  const allow = "Allow list_directory? ";
  const char = small ? 7.2 : 7.8;
  /** Where a line of text ends. */
  const end = (text: string) => blocks.question.x + 16 + text.length * char;
  const middleOf = (box: Box) => box.y + box.h / 2;
  const right = blocks.request.x + blocks.request.w;
  /** A bar begins when something arrives, and grows as the model writes. */
  const grown = (box: Box, arrived: number, written: number): Box => ({
    ...box,
    h: arrived < 1 ? 0 : 26 + (box.h - 26) * written,
  });
  const bars = [
    { box: grown(model.first, seen.sent, seen.request), hot: true },
    { box: grown(model.last, seen.back, seen.answer), hot: false },
  ];
  /** The red box goes between the lines, and around the orange. */
  const spot = (place: Place): Box => {
    if (place === "stopped") return model.stopped;
    const { x, y, w, h } = blocks[place];
    return place === "request"
      ? { x, y: y - 3, w, h: h + 6 }
      : { x, y: y + 3, w, h: h - 6 };
  };
  return (
    <>
      <Screen box={l.code} title="Your code" />
      <Screen box={l.model} title={small ? undefined : "The model"} />
      {small && (
        <text className="title" x={middle(l.model)} y={26} textAnchor="middle">
          Model
        </text>
      )}

      <Text l={l} box={blocks.question} lines={l.question} at={seen.question} />
      <Text
        l={l}
        box={blocks.request}
        lines={l.request}
        at={seen.request}
        hot
      />
      {(seen.allow > 0 || focus === "allow") && (
        <Text l={l} box={blocks.allow} lines={[allow]} dim />
      )}
      <Text
        l={l}
        box={{ ...blocks.allow, x: blocks.allow.x + allow.length * 7.2 }}
        lines={[allowed ? "yes" : "no"]}
        at={seen.allow}
      />
      {allowed && (
        <Text
          l={l}
          box={blocks.read}
          lines={['fs::read_dir("src/components")']}
          at={seen.read}
          dim
        />
      )}
      {found.map((text, i) =>
        seen.result * found.length >= i + 1 ? (
          <Text
            key={text}
            l={l}
            box={{ ...blocks.result, y: blocks.result.y + i * l.step }}
            lines={[text]}
          />
        ) : null,
      )}
      <Text l={l} box={blocks.answer} lines={answer} at={seen.answer} />

      {bars.map(({ box, hot }) =>
        box.h > 0 ? (
          <Bar key={String(hot)} box={box} hot={hot}>
            <text
              data-name=""
              x={middle(box)}
              y={box.y + 18}
              textAnchor="middle"
            >
              writes
            </text>
          </Bar>
        ) : null,
      )}
      {seen.request === 1 && (
        <>
          <rect
            className="wire"
            {...rect(model.stopped)}
            rx={3}
            strokeDasharray="4 5"
          />
          <text
            className="aside"
            x={middle(model.stopped)}
            y={middleOf(model.stopped) + 5}
            textAnchor="middle"
          >
            stopped
          </text>
        </>
      )}

      <Arrow
        from={end(l.question.at(-1)!)}
        to={model.first.x - 4}
        y={middleOf(lastOf(l, blocks.question))}
        at={seen.sent}
      />
      <Arrow
        from={model.first.x}
        to={right + 4}
        y={middleOf(blocks.request)}
        at={Math.min(seen.request * 6, 1)}
        hot
      />
      <Arrow
        from={end(found.at(-1)!)}
        to={model.last.x - 4}
        y={middleOf(lastOf(l, blocks.result)) + 1}
        at={seen.back}
      />
      <Arrow
        from={model.last.x}
        to={small ? right - 4 : end(answer[0]!)}
        y={blocks.answer.y + l.step / 2}
        at={Math.min(seen.answer * 6, 1)}
      />
      <Spot box={focus && spot(focus)} />
    </>
  );
}

/** What your code and the model do, one after the other, for one question. */
export function ToolCall() {
  const { ask, ...live } = useConversation();
  return (
    <Stage<Place, State, Layout>
      label="Your code asks which files are in src/components. The model writes a request with the name list_directory and the path src/components, and stops. Your code reads the folder and sends back three file names. Then the model writes its answer."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Choice
        label="When the model asks, your code"
        value={live.state.allowed ? "yes" : "no"}
        options={[
          { value: "yes", label: "says yes" },
          { value: "no", label: "says no" },
        ]}
        onChange={(answer) => void ask(answer === "yes")}
      />
    </Stage>
  );
}
