import type { ReactNode } from "react";
import { rect, type Box } from "./server";

/**
 * What an engineer sees on a screen: a trace, a chart or a log. It is as dark as
 * a session, and it goes inside a `Stage`, like the parts of a server.
 */

/** The dark ground, with a name at its top left and a note at its top right. */
export function Screen({
  box,
  title,
  code,
  note,
}: {
  box: Box;
  title?: string;
  /** The title is something that was typed, such as a command. */
  code?: boolean;
  note?: string;
}) {
  return (
    <>
      <rect className="glass" {...rect(box)} rx={14} />
      {title && (
        <text
          className="title"
          data-code={code || undefined}
          x={box.x + 16}
          y={box.y + 26}
        >
          {title}
        </text>
      )}
      {note && (
        <text
          className="aside"
          x={box.x + box.w - 16}
          y={box.y + 26}
          textAnchor="end"
        >
          {note}
        </text>
      )}
    </>
  );
}

/** Lines across a chart from top to bottom, each with its time above it. */
export function Ruler({
  box,
  marks,
}: {
  box: Box;
  /** The place of each line, as a part of the width, and what it says. */
  marks: readonly (readonly [at: number, text: string])[];
}) {
  return marks.map(([at, text]) => {
    const x = box.x + at * box.w;
    return (
      <g key={at}>
        <path className="rule" d={`M${x} ${box.y}V${box.y + box.h}`} />
        <text
          className="tick"
          x={x}
          y={box.y - 7}
          textAnchor={at === 0 ? "start" : at === 1 ? "end" : "middle"}
        >
          {text}
        </text>
      </g>
    );
  });
}

/** Lines across a chart from side to side, each with its amount beside it. */
export function Levels({
  box,
  marks,
}: {
  box: Box;
  /** The place of each line, as a part of the height, and what it says. */
  marks: readonly (readonly [at: number, text: string])[];
}) {
  return marks.map(([at, text]) => {
    const y = box.y + (1 - at) * box.h;
    return (
      <g key={text}>
        <path className="rule" d={`M${box.x} ${y}h${box.w}`} />
        <text className="tick" x={box.x - 8} y={y + 4} textAnchor="end">
          {text}
        </text>
      </g>
    );
  });
}

/** A green check mark, beside something that has worked. Its middle is at `x`, `y`.
 * A small one fits in a row, with a red box around it. */
export function Check({
  x,
  y,
  small = false,
}: {
  x: number;
  y: number;
  small?: boolean;
}) {
  return (
    <g
      className="check"
      transform={`translate(${x} ${y})${small ? " scale(0.75)" : ""}`}
    >
      <g>
        <circle r={8} />
        <path d="M-3.6 0.2L-1.1 2.8L3.7 -2.5" />
      </g>
    </g>
  );
}

/** Something that takes time. It is as long as it takes. */
export function Bar({
  box,
  hot = false,
  second = false,
  dim = false,
  children,
}: {
  box: Box;
  hot?: boolean;
  second?: boolean;
  dim?: boolean;
  /** Its text, which it brings with it. */
  children?: ReactNode;
}) {
  return (
    <g
      className="bar"
      data-hot={hot || undefined}
      data-second={second || undefined}
      data-dim={dim || undefined}
    >
      <rect {...rect(box)} rx={3} />
      {children}
    </g>
  );
}

/** Now, on a chart that runs from left to right. */
export function Playhead({ x, y, h }: { x: number; y: number; h: number }) {
  return <path className="playhead" d={`M${x} ${y}v${h}`} />;
}

/** A few words on a line. The colored ones are what the picture follows. */
export interface Words {
  text: string;
  hot?: boolean;
  /** Blue, for the second thing to follow. */
  second?: boolean;
}
export interface Line {
  words: readonly (string | Words)[];
  /** It is what came back, and not what was typed. */
  answer?: boolean;
}
const textOf = (words: string | Words) =>
  typeof words === "string" ? words : words.text;
export const lengthOf = ({ words }: Line) =>
  words.reduce((sum, w) => sum + textOf(w).length, 0);
/** Where text stands on a screen: the start of its first line, and its size. */
export interface Text {
  x: number;
  y: number;
  /** From one line to the next. A red box needs 22 to fit between them. */
  step?: number;
  small?: boolean;
}
const widthOf = ({ small }: Pick<Text, "small">) => (small ? 7.2 : 7.8);
/** Around some letters of a line, for the red box. */
export const around = (
  { x, y, step = 22, small }: Text,
  line: number,
  letters: number,
  from = 0,
): Box => {
  const w = widthOf({ small });
  // It stays clear of the letters before it.
  const inset = from ? 2 : 0;
  return {
    x: x + from * w + inset,
    y: y + line * step - 9,
    w: letters * w - inset,
    h: 11,
  };
};
/** Lines on a screen, with a cursor behind the last letter that was typed. */
export function Typed({
  lines,
  typed = Infinity,
  cursor = true,
  ...text
}: Text & {
  lines: readonly Line[];
  /** How many letters there are so far. */
  typed?: number;
  cursor?: boolean;
}) {
  const { x, y, step = 22, small } = text;
  let left = typed;
  const seen = lines.flatMap((line, i) => {
    const before = left;
    left -= lengthOf(line);
    return before > 0 || i === 0 ? [{ ...line, i, before }] : [];
  });
  const last = seen.at(-1);
  const end = last ? Math.min(lengthOf(last), Math.max(last.before, 0)) : 0;
  return (
    <>
      {seen.map(({ words, answer, i, before }) => {
        let room = before;
        return (
          <text
            key={i}
            className="typed"
            data-answer={answer || undefined}
            data-small={small || undefined}
            x={x}
            y={y + i * step}
            xmlSpace="preserve"
          >
            {words.map((w, k) => {
              const shown = textOf(w).slice(0, Math.max(room, 0));
              room -= textOf(w).length;
              return typeof w === "string" ? (
                shown
              ) : (
                <tspan
                  key={k}
                  data-hot={w.hot || undefined}
                  data-second={w.second || undefined}
                >
                  {shown}
                </tspan>
              );
            })}
          </text>
        );
      })}
      {cursor && (
        <rect
          className="cursor"
          x={x + end * widthOf(text) + 1}
          y={y + (last?.i ?? 0) * step - 11}
          width={7}
          height={14}
        />
      )}
    </>
  );
}
