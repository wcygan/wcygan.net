import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  type Material,
  Mesh,
} from "three";
import type { Vector } from "./path";
import type { ModelPaint, Print } from "./unpack";

/**
 * The site's own type. `capitals` is how high its capital letters are, for a size of
 * 1, and `least` how many pixels it needs at least.
 */
const TYPES = {
  words: {
    font: "Inter, system-ui, sans-serif",
    weight: 600,
    capitals: 0.727,
    least: 40,
  },
  code: {
    font: "Lilex, ui-monospace, monospace",
    weight: 600,
    capitals: 0.7,
    least: 24,
  },
} as const;
const typeOf = ({ mono }: Print) => TYPES[mono ? "code" : "words"];
/** Pixels for each millimeter, enough for the sharpest screens. */
const FINE = 9;
/** How far it lies above what it is printed on. */
const ABOVE = 0.1;

interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The size of its type in pixels. */
  type: number;
}

/** Writes every text of a model on one sheet, and says where each one is. */
function sheet(prints: readonly Print[]) {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d")!;
  const spots = new Map<string, Spot & { print: Print }>();
  const keyOf = ({ size, mono, text }: Print) =>
    `${size} ${mono ?? ""} ${text}`;
  const wide = 2048;
  let [x, y, row] = [0, 0, 0];
  for (const print of prints) {
    if (spots.has(keyOf(print))) continue;
    const { font, weight, capitals, least } = typeOf(print);
    const type = Math.min(300, Math.max(least, (print.size / capitals) * FINE));
    pen.font = `${weight} ${type}px ${font}`;
    const width = Math.ceil(pen.measureText(print.text).width + type * 0.2);
    const height = Math.ceil(type * 1.3);
    if (x + width > wide) [x, y, row] = [0, y + row, 0];
    spots.set(keyOf(print), { x, y, width, height, type, print });
    x += width;
    row = Math.max(row, height);
  }
  canvas.width = wide;
  canvas.height = Math.max(1, y + row);
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = "#fff";
  pen.textAlign = "center";
  pen.textBaseline = "alphabetic";
  for (const { x, y, width, height, type, print } of spots.values()) {
    const { font, weight, capitals } = typeOf(print);
    pen.font = `${weight} ${type}px ${font}`;
    // The middle of its capital letters is in the middle of its spot.
    const line = y + (height + type * capitals) / 2;
    const middle = x + width / 2;
    if (!print.mono) {
      pen.fillText(print.text, middle, line);
      continue;
    }
    // One by one, or the font joins some of them.
    const letters = [...print.text];
    const wide = pen.measureText("0").width;
    letters.forEach((letter, i) =>
      pen.fillText(
        letter,
        middle + (i - (letters.length - 1) / 2) * wide,
        line,
      ),
    );
  }
  return { canvas, spotOf: (print: Print): Spot => spots.get(keyOf(print))! };
}

const mix = (a: Vector, x: number, b: Vector, y: number, c: Vector, z: number) =>
  [0, 1, 2].map((k) => a[k]! * x + b[k]! * y + c[k]! * z) as unknown as Vector; // prettier-ignore

/** Prints the texts of a model on its parts. */
export async function printAll(
  prints: readonly Print[],
  finish: (paint: ModelPaint, letters: CanvasTexture) => Material,
  put: (mesh: Mesh, joint?: string) => void,
) {
  if (!prints.length) return;
  await Promise.all(
    Object.values(TYPES).map((type) => {
      const mine = prints.filter((print) => typeOf(print) === type);
      const all = mine.map(({ text }) => text).join("");
      return (
        all && document.fonts?.load(`${type.weight} 100px ${type.font}`, all)
      );
    }),
  ).catch(() => {});
  const { canvas, spotOf } = sheet(prints);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;

  const groups = new Map<string, Print[]>();
  for (const print of prints) {
    const key = `${print.paint}/${print.joint ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), print]);
  }
  for (const group of groups.values()) {
    const [places, faces, spots, corners]: number[][] = [[], [], [], []];
    for (const print of group) {
      const { size, at, right, top, out, bend, roll, align } = print;
      const spot = spotOf(print);
      const fine = (spot.type * typeOf(print).capitals) / size;
      const [width, height] = [spot.width / fine, spot.height / fine];
      const edge = width / 2 - (spot.type * 0.1) / fine;
      const shift = align === "center" ? 0 : align === "left" ? edge : -edge;
      const [across, down] = [bend ? 16 : 1, roll ? 8 : 1];
      const first = places!.length / 3;
      for (let j = 0; j <= down; j += 1)
        for (let i = 0; i <= across; i += 1) {
          const [s, t] = [i / across, j / down];
          const [u, v] = [(s - 0.5) * width + shift, (0.5 - t) * height];
          const round = bend ?? roll ?? 0;
          const angle = round ? (bend ? u : v) / round : 0;
          const flat = round ? round * Math.sin(angle) : 0;
          const deep = round ? round * (Math.cos(angle) - 1) : 0;
          const face = mix(
            right,
            bend ? Math.sin(angle) : 0,
            top,
            roll ? Math.sin(angle) : 0,
            out,
            Math.cos(angle),
          );
          const place = mix(right, bend ? flat : u, top, roll ? flat : v, out, deep); // prettier-ignore
          places!.push(...place.map((p, k) => at[k]! + p + face[k]! * ABOVE));
          faces!.push(...face);
          spots!.push(
            (spot.x + s * spot.width) / canvas.width,
            1 - (spot.y + t * spot.height) / canvas.height,
          );
        }
      for (let j = 0; j < down; j += 1)
        for (let i = 0; i < across; i += 1) {
          const a = first + j * (across + 1) + i;
          const c = a + across + 1;
          corners!.push(a, c, c + 1, a, c + 1, a + 1);
        }
    }
    const geometry = new BufferGeometry();
    const attribute = (list: number[], many: number) =>
      new BufferAttribute(new Float32Array(list), many);
    geometry.setAttribute("position", attribute(places!, 3));
    geometry.setAttribute("normal", attribute(faces!, 3));
    geometry.setAttribute("uv", attribute(spots!, 2));
    geometry.setIndex(corners!);
    const { paint, joint } = group[0]!;
    const mesh = new Mesh(geometry, finish(paint, texture));
    mesh.receiveShadow = true;
    put(mesh, joint);
  }
  return texture;
}
