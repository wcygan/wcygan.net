import type { ReactNode } from "react";
import { markSvg, type Mark as MarkName } from "./marks";
import { clearOf, shapes, shapeSvg, usual, type Shape } from "./shapes";
import { textWidth } from "./text";
import { materials, size, type as type_, type Paint } from "./tokens";

/** A small sign that means the same everywhere. See `marks.ts`. */
export function Mark({
  mark,
  label,
}: {
  mark: MarkName;
  /** Leave it out when the words beside it already say it. */
  label?: string;
}) {
  return (
    <svg
      className="pieces-mark"
      viewBox="-9 -9 18 18"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: markSvg(mark, 24, "currentColor") }}
    />
  );
}

/** Every chip is as tall as a square one, so a line of text stays even. */
const DEEP = size.machine.d;
const TALL = 1.65;
/** Pixels to a record in a sentence, at the size of a chip's own text. */
const UNIT = (TALL * type_.value) / DEEP;
const em = (records: number) =>
  `${((records * UNIT) / type_.value).toFixed(3)}em`;
/** What is printed on these is a value. On the others it is a name. */
const VALUES: readonly (Shape | undefined)[] = ["sheet", "ticket"];
const USUAL_PAINT: Readonly<Partial<Record<Shape, Paint>>> = {
  hexagon: "machine",
  heart: "follow",
};

/** The outline from the picture, behind the text of a chip. */
function Outline({
  shape,
  text,
  missing,
}: {
  shape: Shape;
  text: string;
  missing?: boolean;
}) {
  const { detail } = shapes[shape];
  const { w: across = 0, d: deep = across, r = size.record.r } = usual[shape];
  const [left, right] = clearOf(shape);
  const words = textWidth(text, type_.value, {
    mono: VALUES.includes(shape),
    weight: 600,
  });
  const w = Math.max(
    (across * DEEP) / deep,
    text ? (words + type_.value * 0.84) / UNIT + left + right : 0.9,
  );
  const piece = { shape, w, d: DEEP, r: shape === "coin" ? w / 2 : r };
  const print = {
    ...materials.record,
    face: "var(--face)",
    print: "var(--print)",
  };
  const box = [-w / 2, -DEEP / 2, w, DEEP].map((v) => (v * UNIT).toFixed(2));
  return (
    <svg
      aria-hidden
      width={em(w)}
      height={em(DEEP)}
      viewBox={box.join(" ")}
      dangerouslySetInnerHTML={{
        __html:
          shapeSvg(
            piece,
            UNIT,
            'class="pieces-outline" vector-effect="non-scaling-stroke"',
          ) +
          ((!missing && detail?.(w * UNIT, DEEP * UNIT, print, UNIT)) || ""),
      }}
    />
  );
}

/** No room for words on these. Their name goes beside them, as in a picture. */
type Wordless =
  | "cloud"
  | "coin"
  | "heart"
  | "lock"
  | "phone"
  | "robot"
  | "tunnel";
export type ChipProps = {
  paint?: Paint;
  /** A database, a request, a point or a state: anything round in the picture. */
  round?: boolean;
  /** An empty place. Say what is missing in `label`. */
  missing?: boolean;
} & (
  | {
      /** What kind of thing it is, when that is not a plain square. */
      shape?: Exclude<Shape, Wordless | "house" | "step-down">;
      children?: ReactNode;
      /** What it is, when nothing is printed on it. */
      label?: string;
    }
  | { shape: Wordless; children?: never; label: string }
);
/**
 * A piece in a sentence. It has the same color, shape and text as the piece in
 * the picture it refers to, so the reader can find it without a key.
 */
export function Chip({
  children,
  shape,
  paint = (shape && USUAL_PAINT[shape]) ?? "record",
  round,
  missing,
  label,
}: ChipProps) {
  const [left, right, above, below] = clearOf(shape).map(em);
  return (
    <span
      className="pieces-chip"
      data-paint={paint}
      data-shape={shape}
      data-value={VALUES.includes(shape) || undefined}
      data-round={round || undefined}
      data-missing={missing || undefined}
      data-blank={children === undefined || undefined}
      {...(label ? { role: "img", "aria-label": label } : {})}
    >
      {shape && children !== undefined ? (
        <span style={{ padding: `${above} ${right} ${below} ${left}` }}>
          {children}
        </span>
      ) : (
        children
      )}
      {shape && (
        <Outline
          shape={shape}
          missing={missing}
          text={
            typeof children === "string" || typeof children === "number"
              ? String(children)
              : ""
          }
        />
      )}
    </span>
  );
}
