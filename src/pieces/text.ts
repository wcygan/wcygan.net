/**
 * How wide text will be, without a browser. Pictures are drawn on the server,
 * so labels have to be placed and measured before any font has loaded.
 */

// Inter's advance widths in hundredths of an em, for characters 32 to 126.
const REGULAR =
  "28 29 47 63 64 98 64 30 36 36 50 66 29 46 29 36 63 41 61 62 65 59 62 57 62 62 29 30 66 66 66 51 97 69 65 73 72 60 59 75 74 27 57 67 57 90 75 76 64 76 64 64 65 74 69 99 68 68 63 36 36 36 47 46 32 56 61 57 61 58 37 61 59 24 24 55 24 88 59 60 61 61 38 53 33 59 56 82 55 56 55 43 33 43 66";
const SEMIBOLD =
  "25 32 52 64 65 100 66 33 37 37 54 67 32 47 32 38 66 42 62 64 67 61 64 58 64 64 32 33 67 67 67 54 100 73 66 74 72 61 59 75 75 28 58 70 57 92 76 77 65 77 65 65 66 74 73 102 72 71 65 37 38 37 48 47 35 57 62 58 62 59 39 63 61 26 26 57 26 90 61 61 62 62 40 55 35 61 59 84 57 59 57 45 36 45 67";
const widths = [REGULAR, SEMIBOLD].map((list) => list.split(" ").map(Number));
const OTHER: Readonly<Record<string, number>> = {
  "–": 50,
  "—": 100,
  "→": 100,
  "←": 100,
  "×": 67,
  "°": 46,
  "·": 30,
  "…": 91,
  "’": 28,
  "“": 47,
  "”": 47,
  "≥": 55,
  "≤": 55,
};

/** Lilex gives every character the same width. */
export const MONO = 0.6;

/** Width of one line of text in pixels. */
export function textWidth(
  text: string,
  size: number,
  { mono = false, weight = 500 }: { mono?: boolean; weight?: number } = {},
): number {
  const characters = [...text];
  if (mono) return characters.length * MONO * size;
  const [regular, semibold] = widths as [number[], number[]];
  const bold = Math.min(1, Math.max(0, (weight - 400) / 200));
  let total = 0;
  for (const character of characters) {
    const i = character.charCodeAt(0) - 32;
    const from = regular[i];
    total +=
      from === undefined
        ? (OTHER[character] ?? 62)
        : from + ((semibold[i] ?? from) - from) * bold;
  }
  return (total * size) / 100;
}
