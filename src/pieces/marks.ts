/** Small signs that stand beside words. What a picture shows has a shape of its own. */
export type Mark = "check" | "cross";

/** What to call a mark in text. */
export const markMeaning: Readonly<Record<Mark, string>> = {
  check: "done, stored or agreed",
  cross: "refused or failed",
};

// Drawn on a 24 by 24 square centered on zero.
const LINES: Readonly<Record<Mark, string>> = {
  check: "M-6.5 .5L-2 5 6.5 -5",
  cross: "M-5.2 -5.2L5.2 5.2M5.2 -5.2L-5.2 5.2",
};

/** The mark as SVG, `size` pixels across. */
export const markSvg = (mark: Mark, size: number, color: string): string =>
  `<g transform="scale(${Math.round((size / 24) * 1000) / 1000})"><path d="${LINES[mark]}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
