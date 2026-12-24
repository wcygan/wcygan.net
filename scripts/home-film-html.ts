import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const PRELOADS = /<link rel="modulepreload"[^>]*>/g;
/** The framework's last script: it runs the page's own code. */
const START = /(<script type="module"[^>]*>)import\([^)]*\);?(<\/script>)/g;

/**
 * Lets the film on the home page go first. The framework asks for the page's own
 * code, React included, before anything else, which holds up the film on a slow
 * connection. A script in the page asks for it later instead: see `run` in
 * src/home/film/first.ts. The last script stays, but empty, because React
 * expects to find it.
 */
export function filmFirst(html: string): string {
  assert.equal(
    html.match(START)?.length,
    1,
    "The framework starts the home page in an unknown way",
  );
  assert(html.includes("bayPage"), "Nothing starts the home page's own code");
  return html.replace(PRELOADS, "").replace(START, "$1$2");
}

export async function letFilmGoFirst(outputDirectory: string) {
  const file = join(outputDirectory, "index.html");
  await writeFile(file, filmFirst(await readFile(file, "utf8")));
}
