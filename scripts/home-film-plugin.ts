import type { Plugin } from "vite";

const VIRTUAL_ID = "virtual:home-film";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const HOME = "/src/home/HomePage.tsx";
const SCENE = "/src/home/film/scene/index.ts";
const WORKER = "/src/home/film/load/worker.ts";

/**
 * Serves the film's data in development, and makes the film start sooner in
 * production:
 *
 * - The build of the pages learns which files of the browser's build hold the
 *   film's code, so that the HTML can ask for them before any other code runs.
 *   The browser's build is done first.
 * - Browsers may keep the film's files for good. Their names change with their
 *   content. Every file has a rule of its own, because a rule for all of
 *   /assets/ would also make browsers keep a "not found" for a year.
 */
export function homeFilmPlugin(): Plugin {
  let scene: string[] = [];
  let worker = "";

  return {
    name: "wcygan-home-film",
    configResolved(config) {
      if (config.command !== "serve") return;
      scene = [SCENE];
      worker = `${WORKER}?worker_file&type=module`;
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
      const film = chunkOf(SCENE);
      const makers = files.find((file) =>
        /\/worker-[^/]+\.js$/.test(file.fileName),
      );
      if (!makers) this.error("The film's worker is in no file");
      scene = [...needs(film.fileName)].map((name) => `/${name}`);
      worker = `/${makers.fileName}`;

      const kept = new Set([makers.fileName]);
      for (const entry of files)
        if (entry.type === "chunk" && entry.isEntry)
          needs(entry.fileName, kept);
      for (const name of [home.fileName, ...home.dynamicImports])
        needs(name, kept);
      for (const name of [...kept]) {
        const file = bundle[name];
        if (file?.type === "chunk")
          file.viteMetadata?.importedAssets.forEach((asset) => kept.add(asset));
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
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      return id === RESOLVED_ID
        ? `export const scene = ${JSON.stringify(scene)};\nexport const worker = ${JSON.stringify(worker)};`
        : null;
    },
  };
}
