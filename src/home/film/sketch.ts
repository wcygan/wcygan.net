/**
 * Soft sketches of the bay, made of a few broad waves of light and color. The page's HTML holds one for each place where a visit can begin, so the very first thing to see is
 * already the right view. The still then only makes it sharp. All of them together take less room than one icon would as a picture.
 */

/** Dots of a sketch. The browser enlarges it, and it is so soft that nobody can tell. */
export const DOTS = { width: 56, height: 32 };
/** One of the waves: what it changes (0: how light, 1: how yellow, 2: how red), how many half waves fit into the width and the height, and how strong it can be. */
export type Wave = [what: number, across: number, down: number, most: number];

// The source of the two functions below is also written into the page's HTML, to run before any other script has arrived, so they must not use anything from outside.

/** The waves that sketches are made of, in the order of their letters. */
export function waves() {
  const all: Wave[] = [];
  [
    [18, 11, 270],
    [9, 6, 130],
    [9, 6, 130],
  ].forEach(([wide, high, most], what) => {
    for (let across = 0; across < wide; across++)
      for (let down = 0; down < high; down++)
        if ((across / wide) ** 2 + (down / high) ** 2 < 1)
          all.push([what, across, down, most / (1 + across + down)]);
  });
  return all;
}

/** Draws a sketch. Each of its letters says how strong one of the waves is. Tells the color at the middle of the upper edge. */
export function draw(
  canvas: HTMLCanvasElement,
  letters: string,
  waves: readonly Wave[],
) {
  const { width, height } = canvas,
    paper = canvas.getContext("2d")!,
    picture = paper.createImageData(width, height),
    { data } = picture,
    halves = (size: number) =>
      Array.from({ length: 18 }, (_, many) =>
        Float32Array.from({ length: size }, (_, at) =>
          Math.cos((Math.PI / size) * (at + 0.5) * many),
        ),
      ),
    [along, up] = [halves(width), halves(height)],
    /** How strong each wave across is in every row: first those of light, then of yellow, then of red. */
    rows: Float32Array[][] = [[], [], []];
  waves.forEach(([what, across, down, most], n) => {
    const row = (rows[what][across] ??= new Float32Array(height)),
      strong = ((letters.charCodeAt(n) - 79) / 31) * most;
    for (let y = 0; y < height; y++) row[y] += strong * up[down][y];
  });
  for (let y = 0, at = 0; y < height; y++)
    for (let x = 0; x < width; x++, at += 4) {
      const sums = [0, 0, 0];
      for (let what = 0; what < 3; what++)
        for (let n = 0; n < rows[what].length; n++)
          sums[what] += rows[what][n][y] * along[n][x];
      const [light, yellow, red] = sums,
        blue = light - (2 / 3) * yellow,
        warm = (3 * light - blue) / 2;
      data[at] = warm + red / 2;
      data[at + 1] = warm - red / 2;
      data[at + 2] = blue;
      data[at + 3] = 255;
    }
  paper.putImageData(picture, 0, 0);
  return `rgb(${data.slice(width * 2, width * 2 + 3)})`;
}

/** Makes the letters of a sketch from a picture, of which every dot has three bytes. Only `scripts/film/stills.ts` needs it. */
export function sketch(
  picture: ArrayLike<number>,
  width: number,
  height: number,
) {
  const half = (many: number, at: number, size: number) =>
    Math.cos((Math.PI / size) * (at + 0.5) * many);
  return waves()
    .map(([what, across, down, most]) => {
      let sum = 0;
      for (let y = 0, at = 0; y < height; y++)
        for (let x = 0; x < width; x++, at += 3) {
          const [r, g, b] = [picture[at], picture[at + 1], picture[at + 2]];
          sum +=
            [(r + g + b) / 3, (r + g) / 2 - b, r - g][what] *
            half(across, x, width) *
            half(down, y, height);
        }
      const strong = (sum / width / height) * (across ? 2 : 1) * (down ? 2 : 1);
      return String.fromCharCode(
        79 + Math.max(-31, Math.min(31, Math.round((strong / most) * 31))),
      );
    })
    .join("");
}
