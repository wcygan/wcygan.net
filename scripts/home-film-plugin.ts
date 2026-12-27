import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { LATE_SHADERS } from "../src/home/film/draw/shaders-late";

const VIRTUAL_ID = "virtual:home-film";
const FILES_ID = "virtual:home-film-files";
/** Folders of files that keep their names, and what those are called in the build. */
const FOLDERS = {
  LAKE: { from: "/src/home/film/files/lake/", to: "lake" },
  STILLS: { from: "/src/home/film/stills/", to: "stills" },
};
const HOME = "/src/home/HomePage.tsx";
const FILM = "/src/home/film/play.ts";
const WORKER = "/src/home/film/load/worker.ts";
const SHADERS = "/src/home/film/draw/shaders-late.ts";
/** Parts of the home page that it loads when it needs them, as the build names them. */
const OWN = /(^|\/)(play|still|live)-[^/]+$/;

/**
 * Serves the film's data in development, and makes the film start sooner in
 * production:
 *
 * - The build of the pages learns which files of the browser's build hold the
 *   film's code and the page's own, so that a script in the HTML can run the
 *   film first. The browser's build is done first.
 * - The page asks for the film's code and for its own by itself. Vite would do
 *   so a second time, and Safari would then load them twice.
 * - The files of the lake and the stills keep their names, which the page works
 *   out by itself, in folders that are named after what they hold.
 * - The shaders that come later travel as finished text, without comments and
 *   without the code that puts them together.
 * - Browsers may keep the film's files for good. Their names change with their
 *   content. Every file has a rule of its own, because a rule for all of
 *   /assets/ would also make browsers keep a "not found" for a year. Only the
 *   files in one folder share theirs.
 */
export function homeFilmPlugin(): Plugin {
  /** Files to run, each with all others that it can't run without behind it. */
  let film: string[] = [];
  let page: string[] = [];
  let worker = "";
  let building = false;
  /** Those folders: the address of each, and what is in it. */
  const folders = Object.entries(FOLDERS).map(([name, { from, to }]) => ({
    name,
    from,
    to,
    at: from,
    files: [] as { name: string; source: Uint8Array }[],
  }));

  return {
    name: "wcygan-home-film",
    config: () => ({
      build: {
        modulePreload: {
          resolveDependencies: (file, needed) => (OWN.test(file) ? [] : needed),
        },
      },
    }),
    configResolved(config) {
      building = config.command === "build";
      if (building) {
        for (const folder of folders) {
          const from = join(config.root, folder.from);
          const hash = createHash("sha256");
          folder.files = readdirSync(from)
            .sort()
            .map((name) => ({ name, source: readFileSync(join(from, name)) }));
          for (const { name, source } of folder.files)
            hash.update(name).update(source);
          folder.at = `/assets/${folder.to}-${hash.digest("hex").slice(0, 8)}/`;
        }
        return;
      }
      film = [FILM];
      // The page fetches this as text, so it has to be whole. The real code is in many files, and this brings them.
      worker = `data:text/javascript,import(location.origin+"${WORKER}?worker_file&type=module")`;
    },
    configureServer(server) {
      // Nitro answers every fetch() itself, but only Vite knows these files. It
      // leaves requests for pictures to Vite.
      server.middlewares.use((request, _response, next) => {
        if (
          request.url?.startsWith("/src/home/") &&
          request.headers["sec-fetch-dest"] === "empty"
        )
          request.headers["sec-fetch-dest"] = "image";
        next();
      });
    },
    generateBundle(_options, bundle) {
      if (this.environment.name !== "client") return;
      const files = Object.values(bundle);
      const chunkOf = (module: string) => {
        const chunk = files.find(
          (file) =>
            file.type === "chunk" &&
            file.moduleIds.some((id) => id.endsWith(module)),
        );
        if (chunk?.type !== "chunk") this.error(`${module} is in no file`);
        return chunk;
      };
      /** A file of code, and all others that it can't run without. */
      const needs = (name: string, known = new Set<string>()) => {
        const file = bundle[name];
        if (known.has(name) || file?.type !== "chunk") return known;
        known.add(name);
        for (const other of file.imports) needs(other, known);
        return known;
      };

      const home = chunkOf(HOME);
      const start = files.find((file) => file.type === "chunk" && file.isEntry);
      const makers = files.find((file) =>
        /\/worker-[^/]+\.js$/.test(file.fileName),
      );
      if (!start) this.error("The page's own code is in no file");
      if (!makers) this.error("The film's worker is in no file");
      const play = chunkOf(FILM);
      const address = (name: string) => `/${name}`;
      film = [...needs(play.fileName)].map(address);
      page = [...needs(home.fileName, needs(start.fileName))].map(address);
      worker = address(makers.fileName);
      const shared = film.filter((file) => page.includes(file));
      if (shared.length)
        this.error(
          `The film would wait for the page's own code in ${shared.join(", ")}. Don't import from the film into a component`,
        );

      const kept = new Set([makers.fileName]);
      for (const name of [
        start.fileName,
        home.fileName,
        ...home.dynamicImports,
        ...play.dynamicImports,
      ])
        needs(name, kept);
      for (const name of [...kept]) {
        const file = bundle[name];
        if (file?.type === "chunk")
          file.viteMetadata?.importedAssets.forEach((asset) => kept.add(asset));
      }
      for (const { at, files } of folders) {
        for (const { name, source } of files)
          this.emitFile({
            type: "asset",
            fileName: `${at.slice(1)}${name}`,
            source,
          });
        kept.add(`${at.slice(1)}*`);
      }
      // Cloudflare takes at most 100 rules.
      if (kept.size > 100) this.error(`${kept.size} files are too many rules`);
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: [...kept]
          .sort()
          .map(
            (name) =>
              `/${name}\n  Cache-Control: public, max-age=31536000, immutable\n`,
          )
          .join(""),
      });
    },
    transform(_code, id) {
      if (building && id.endsWith(SHADERS))
        return {
          code: `export const LATE_SHADERS = ${JSON.stringify(LATE_SHADERS)};`,
          map: null,
        };
    },
    resolveId(id) {
      return id === VIRTUAL_ID || id === FILES_ID ? `\0${id}` : null;
    },
    load(id) {
      if (id === `\0${FILES_ID}`)
        return folders
          .map(
            ({ name, at }) => `export const ${name} = ${JSON.stringify(at)};`,
          )
          .join("\n");
      return id === `\0${VIRTUAL_ID}`
        ? Object.entries({ film, page, worker })
            .map(
              ([name, value]) =>
                `export const ${name} = ${JSON.stringify(value)};`,
            )
            .join("\n")
        : null;
    },
  };
}
