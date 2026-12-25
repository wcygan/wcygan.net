import type { ShikiTransformer } from "shiki";

/** The lines a post points at, written after the language: `sql {3}` or `sql {2,4-6}`. */
export function linesIn(meta = ""): ReadonlySet<number> {
  const lines = new Set<number>();
  for (const part of /\{([\d,\s-]+)\}/.exec(meta)?.[1]?.split(",") ?? []) {
    const [from, to = from] = part.split("-").map(Number);
    if (!from || !to) continue;
    for (let line = from; line <= to; line++) lines.add(line);
  }
  return lines;
}

/** Marks those lines in orange. It goes with the other transformers in `vite.config.ts`. */
export const followLines = (): ShikiTransformer => ({
  name: "pieces-follow-lines",
  line(node, line) {
    if (linesIn(this.options.meta?.__raw).has(line))
      node.properties["data-follow"] = "";
  },
});
