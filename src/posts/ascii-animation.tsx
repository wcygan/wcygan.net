import frames from "~/data/hotdog-frames.json";
import { Slider, Switch } from "~/pieces";
import { Screen } from "~/pieces/screen";
import { Spot, Stage, useServer, type Box, type Live } from "~/pieces/server";

/** One of the 120 pages that the animation above shows: 41 lines of HTML. */
const page = frames.frame_071;
/** These lines have letters. The others are only spaces. A reader counts them from 1. */
const [first, last] = [12, 30];
/** So do these columns. */
const [left, right] = [16, 83];
/** The line that goes through the mustard. */
const middle = 16;

type Kind = "bun" | "dog" | "mustard";
const food: Record<Kind, string> = {
  bun: "bun",
  dog: "sausage",
  mustard: "mustard",
};
/** As in the animation, which has them in app.css. */
const colors: Record<Kind, string> = {
  bun: "#c98a4a",
  dog: "#d34a2a",
  mustard: "#f6c43a",
};
/** Thin letters need a lighter red. */
const inks: Record<Kind, string> = { ...colors, dog: "#ee7352" };
const [plain, tag] = ["#d8d5cb", "#b9b7ae"];

/** The parts of a line: its spans, and the spaces between them. */
const partsOf = (line: string) => {
  let next = 0;
  return [...line.matchAll(/<span class="(\w+)">(.*?)<\/span>|([^<]+)/g)].map(
    ([, kind, inside, spaces]) => {
      const text = inside ?? spaces!;
      const at = next;
      next += text.length;
      return { kind: kind as Kind | undefined, text, at };
    },
  );
};
const lines = page.map(partsOf);

const contents = (line: number) => {
  const seen = lines[line]!.flatMap(({ kind }) => (kind ? [food[kind]] : []))
    // A gap doesn't make it another part.
    .filter((name, i, all) => name !== all[i - 1]);
  const end = seen.pop();
  return seen.length ? `${seen.join(", ")} and ${end}` : `all ${end}`;
};
const about = (line: number, classes: boolean) =>
  !classes
    ? `Line ${line + 1} is only letters now.`
    : `Line ${line + 1} is ${contents(line)}.${line === middle ? " A class gives each part its color." : ""}`;

interface State extends Live<"line"> {
  /** How many lines are in the picture so far. */
  there: number;
  /** The one that is shown as text. */
  line: number;
  classes: boolean;
}
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  there: last + 1,
  line: middle,
  classes: true,
  focus: "line",
  says: about(middle, true),
};
const fresh: State = {
  ...done,
  there: first + 1,
  line: first,
  says: "This is one page of the animation. It is only text.",
};

function usePage() {
  const { state, now, set, run, stop } = useServer<"line", State>(done);
  const show = (change: Partial<State>, says: string) =>
    void run(async ({ look }) => {
      set({ there: last + 1, ...change });
      await look("line", says, 0);
    });
  return {
    state,
    pick: (line: number) => show({ line }, about(line, now.current.classes)),
    turn: (classes: boolean) =>
      show(
        { classes },
        classes
          ? about(now.current.line, true)
          : "Without classes it is a gray shape: nine in ten letters are the same ~.",
      ),
    again: () => {
      stop();
      set(fresh);
    },
    play: () =>
      void run(async ({ look, pause }) => {
        await look("line", fresh.says, 2400);
        for (let line = first + 1; line < middle; line += 1) {
          set({ line, there: line + 1 });
          await look(
            "line",
            "Each line of text is one row of the picture.",
            1200,
          );
        }
        set({ line: middle, there: middle + 1 });
        await look("line", `Line ${middle + 1} is ${contents(middle)}.`, 2600);
        // The others follow while the red box stays, so the text can be read.
        for (let there = middle + 2; there <= last + 1; there += 1) {
          set({ there });
          await pause(120);
        }
        await look("line", done.says, 0);
      }),
    stop,
  };
}

/** The letters of the page, at their full size. */
const cell = { w: 7.8, h: 13.65 };
interface Layout {
  width: number;
  height: number;
  page: Box;
  /** Where the first letter is, and how large the letters are. */
  letters: { x: number; y: number; scale: number };
  text: Box;
  /** How many letters go into one row of the text, and how far apart rows are. */
  across: number;
  step: number;
  small: boolean;
}
const wide: Layout = {
  width: 644,
  height: 401,
  page: { x: 0, y: 0, w: 644, h: 287 },
  letters: { x: 57, y: 14, scale: 1 },
  text: { x: 0, y: 297, w: 644, h: 104 },
  across: 78,
  step: 20,
  small: false,
};
const narrow: Layout = {
  width: 342,
  height: 343,
  page: { x: 0, y: 0, w: 342, h: 203 },
  letters: { x: 14.5, y: 37, scale: 0.59 },
  text: { x: 0, y: 213, w: 342, h: 130 },
  across: 43,
  step: 17,
  small: true,
};

interface Piece {
  text: string;
  ink: string;
}
/** The HTML of a line, without the spaces around it, in rows that fit on the screen. */
function rowsOf(line: number, across: number, classes: boolean) {
  const rows: Piece[][] = [[]];
  let room = across;
  const next = () => {
    rows.push([]);
    room = across;
  };
  const put = (text: string, ink: string) => {
    for (let from = 0; from < text.length; ) {
      if (!room) next();
      const some = text.slice(from, from + room);
      rows.at(-1)!.push({ text: some, ink });
      from += some.length;
      room -= some.length;
    }
  };
  const parts = lines[line]!;
  for (const { kind, text } of parts.slice(
    parts.findIndex(({ kind }) => kind),
    parts.findLastIndex(({ kind }) => kind) + 1,
  )) {
    if (!kind || !classes) {
      put(text, plain);
      continue;
    }
    const [open, name, close] = ['<span class="', kind, '">'];
    const start = open.length + name.length + close.length;
    const all = start + text.length + 7;
    if (all > room && (all <= across || start > room)) next();
    put(open, tag);
    put(name, inks[kind]);
    put(close, tag);
    put(text, inks[kind]);
    if (room < 7) next();
    put("</span>", tag);
  }
  return rows;
}

/** A dark screen. Its note is beside the title, because the page has letters at the right. */
function Sheet({
  box,
  title,
  note,
}: {
  box: Box;
  title: string;
  note: string;
}) {
  return (
    <>
      <Screen box={box} title={title} code />
      <text
        className="aside"
        x={box.x + 28 + title.length * cell.w}
        y={box.y + 26}
      >
        {note}
      </text>
    </>
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { there, line, classes, focus } = state;
  const { x, y, scale } = l.letters;
  const inked = lines[line]!.filter(({ kind }) => kind);
  const end = inked.at(-1)!;
  const [from, to] = [inked[0]!.at, end.at + end.text.length];
  return (
    <>
      <Sheet box={l.page} title="frame_071" note="one of 120 pages" />
      <g
        data-letters
        transform={`translate(${x} ${y}) scale(${scale})`}
        fontFamily="var(--pieces-mono)"
        fontSize={13}
        fontWeight={700}
      >
        {lines.slice(first, there).map((parts, i) => (
          <text key={i} y={i * cell.h + 11}>
            {parts.map(
              ({ kind, text, at }) =>
                kind && (
                  <tspan
                    key={at}
                    x={(at - left) * cell.w}
                    fill={classes ? colors[kind] : plain}
                  >
                    {text}
                  </tspan>
                ),
            )}
          </text>
        ))}
        {/* In the gaps between the rows, so it covers no letter. */}
        <Spot
          box={
            focus && {
              x: (from - left) * cell.w + 1,
              y: (line - first) * cell.h + 5.7,
              w: (to - from) * cell.w - 2,
              h: cell.h - 10,
            }
          }
        />
      </g>

      <Sheet
        box={l.text}
        title={`line ${line + 1}`}
        note={classes ? "hotdog-frames.json" : "without classes"}
      />
      {rowsOf(line, l.across, classes).map((pieces, i) => (
        <text
          key={i}
          className="typed"
          data-small={l.small || undefined}
          x={l.text.x + 16}
          y={l.text.y + 49 + i * l.step}
          xmlSpace="preserve"
          // As it is in the file. The font would join </ into one sign.
          style={{ fontVariantLigatures: "none" }}
        >
          {pieces.map(({ text, ink }, k) => (
            <tspan key={k} fill={ink}>
              {text}
            </tspan>
          ))}
        </text>
      ))}
    </>
  );
}

/** One page of letters, and the HTML of one of its lines. */
export function Page() {
  const { pick, turn, ...live } = usePage();
  const { line, classes } = live.state;
  return (
    <Stage<"line", State, Layout>
      label={`A hot dog that is made of letters, ${right - left + 1} across and ${last - first + 1} down, and the HTML of one of its lines`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Slider
        label="Line"
        value={line + 1}
        min={first + 1}
        max={last + 1}
        onChange={(count) => pick(count - 1)}
      />
      <Switch label="Color classes" on={classes} onChange={turn} />
    </Stage>
  );
}
