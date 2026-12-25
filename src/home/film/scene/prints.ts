/** Small drawings that are made at the start instead of being downloaded: sails, spinnakers and flags, and the mail boat's name. */

/** Makes an empty picture to draw on. */
export type Blank = (
  width: number,
  height: number,
) => {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
};
export const blank: Blank = (width, height) => {
  if (typeof document === "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    return {
      canvas,
      c: canvas.getContext("2d", { willReadFrequently: true })!,
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, c: canvas.getContext("2d", { willReadFrequently: true })! };
};

/** Pictures on the cloth: cells of one small drawing, 8 across and 4 down. */
export const CELL = {
  plain: 0,
  usa: 1,
  burgee: 2,
  stripes: 3,
  kites: 20,
} as const;
/** The cells of the scows' mainsails, each with a number of its own. */
export const SAILS = {
  A: [8, 9, 4, 5],
  E: [10, 11, 12, 13, 14, 15, 6, 7],
  C: [16, 17, 18, 19, 30, 31],
} as const;
export const KITE_COUNT = 10;
const NUMBERS = {
  A: [7, 19, 44, 3],
  E: [12, 41, 5, 88, 26, 63, 71, 34],
  C: [14, 37, 52, 9, 66, 21],
} as const;

// Both drawings are upside down, because graphics cards count rows from the bottom.
/** Sail numbers, spinnaker panels and flags. */
export function drawCloth(blank: Blank) {
  const w = 128,
    h = 256,
    { canvas, c } = blank(w * 8, h * 4);
  c.translate(0, h * 4);
  c.scale(1, -1);
  const cell = (n: number, draw: () => void) => {
    c.save();
    c.beginPath();
    c.rect((n % 8) * w, Math.floor(n / 8) * h, w, h);
    c.clip();
    c.translate((n % 8) * w, Math.floor(n / 8) * h);
    draw();
    c.restore();
  };
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  // Flags are drawn on their side: the pole edge is the top of the cell.
  cell(CELL.usa, () => {
    for (let i = 0; i < 13; i++) {
      c.fillStyle = i % 2 ? "#f6f3ec" : "#b22234";
      c.fillRect((i * w) / 13, 0, w / 13 + 1, h);
    }
    c.fillStyle = "#2f3560";
    c.fillRect((6 * w) / 13, 0, w, h * 0.4);
    c.fillStyle = "#fff";
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < (i % 2 ? 5 : 6); j++) {
        c.beginPath();
        c.arc(
          (6 * w) / 13 + 7 + i * 6.7,
          h * 0.4 * ((j + (i % 2 ? 1 : 0.5)) / 6),
          1.7,
          0,
          7,
        );
        c.fill();
      }
  });
  cell(CELL.burgee, () => {
    c.fillStyle = "#1f3d73";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#f7f3e8";
    c.fillRect(w * 0.36, 0, w * 0.28, h);
    c.fillStyle = "#c8343a";
    c.beginPath();
    c.arc(w / 2, h * 0.28, 17, 0, 7);
    c.fill();
  });
  cell(CELL.stripes, () => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#fff" : "#c8343a";
      c.fillRect(0, (i * h) / 8, w, h / 8 + 1);
    }
  });
  const inks = ["#1c3f77", "#b3262b", "#20262b"],
    sail = (kind: string, number: number, i: number) => {
      c.fillStyle = "#fbfaf5";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(70,90,110,.28)";
      c.lineWidth = 1.1;
      for (let k = 1; k < 13; k++) {
        c.beginPath();
        c.moveTo(0, (k * h) / 13 + 5);
        c.lineTo(w, (k * h) / 13 - 5);
        c.stroke();
      }
      c.strokeStyle = "rgba(60,70,85,.55)";
      c.lineWidth = 2;
      for (let k = 1; k < 5; k++) {
        c.beginPath();
        c.moveTo(0, (k * h) / 5 + 7);
        c.lineTo(w, (k * h) / 5 - 7);
        c.stroke();
      } // battens
      c.fillStyle = inks[i % inks.length];
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "800 40px system-ui, sans-serif";
      c.fillText(kind, w * 0.46, h * 0.3);
      c.font = "700 30px system-ui, sans-serif";
      c.fillText(String(number), w * 0.46, h * 0.47);
    };
  for (const kind of ["A", "E", "C"] as const)
    SAILS[kind].forEach((n, i) =>
      cell(n, () => sail(kind, NUMBERS[kind][i], n)),
    );
  const kites: [string, string, string][] = [
    ["#d9343a", "#ffffff", "#1f4f9e"],
    ["#1f7fc4", "#ffd23f", "#1f7fc4"],
    ["#f26a1b", "#ffffff", "#f26a1b"],
    ["#1c9c7d", "#f7f3e8", "#124f45"],
    ["#ffd23f", "#d9343a", "#ffd23f"],
    ["#6a3fa0", "#ff7bac", "#6a3fa0"],
    ["#e8447a", "#ffffff", "#1f4f9e"],
    ["#23b5d3", "#ffffff", "#0b5c86"],
    ["#c8343a", "#20262b", "#c8343a"],
    ["#8bc53f", "#ffffff", "#1c7c54"],
  ];
  kites.forEach((k, i) =>
    cell(CELL.kites + i, () => {
      if (i % 3 === 0)
        for (let j = 0; j < 3; j++) {
          c.fillStyle = k[j];
          c.fillRect((j * w) / 3, 0, w / 3 + 1, h);
        }
      // upright panels
      else if (i % 3 === 1)
        for (let j = 0; j < 7; j++) {
          c.fillStyle = k[j % 2];
          c.fillRect(0, (j * h) / 7, w, h / 7 + 1);
        }
      // bands
      else
        for (let j = 0; j < 9; j++) {
          c.fillStyle = k[j % 3];
          c.beginPath();
          c.moveTo(w / 2, h * 0.42);
          const a = (j / 9) * 6.283,
            b = ((j + 1.03) / 9) * 6.283;
          c.lineTo(w / 2 + Math.cos(a) * 300, h * 0.42 + Math.sin(a) * 300);
          c.lineTo(w / 2 + Math.cos(b) * 300, h * 0.42 + Math.sin(b) * 300);
          c.fill();
        }
    }),
  );
  return { canvas, c };
}

/** Gold letters on varnish, as on the mail boat's real bow. */
export function drawBoard(blank: Blank) {
  const { canvas, c } = blank(1024, 144);
  c.translate(0, 144);
  c.scale(1, -1);
  c.fillStyle = "#6b3214";
  c.fillRect(0, 0, 1024, 144);
  c.strokeStyle = "#d9b45a";
  c.lineWidth = 6;
  c.strokeRect(9, 9, 1006, 126);
  c.fillStyle = "#ecc86a";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "700 40px Georgia, serif";
  c.fillText("U.S. MAILBOAT", 512, 44);
  c.font = "700 66px Georgia, serif";
  c.fillText("WALWORTH", 512, 97);
  return { canvas, c };
}
