import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");

export async function run(command: string[]) {
  const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`${command[0]} failed: ${stderr || stdout}`);
  return stdout;
}

/**
 * Puts the model of a post, and what draws it, in one script. Instead of a post it
 * can be the path of a file like `replication.machine.ts`.
 */
async function bundle(slug: string, folder: string) {
  const entry = join(folder, "entry.ts");
  const from = (file: string) => JSON.stringify(join(root, "src", file));
  await Bun.write(
    entry,
    `import { createStage } from ${from("pieces/model/stage.ts")};
import { shapesOf } from ${from("pieces/model/live.ts")};
import { project } from ${from("pieces/model/view.ts")};
import { check, partsOf } from ${JSON.stringify(join(import.meta.dirname, "check.ts"))};
import { machine, scene } from ${slug.endsWith(".ts") ? JSON.stringify(resolve(slug)) : from(`posts/${slug}.machine.ts`)};
Object.assign(window, { createStage, shapesOf, project, check, partsOf, make: machine, scene });`,
  );
  const built = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    plugins: [
      {
        name: "files",
        setup(build) {
          build.onResolve({ filter: /\?url$/ }, ({ path, importer }) => ({
            path: resolve(importer, "..", path.replace("?url", "")),
            namespace: "file-url",
          }));
          build.onLoad({ filter: /.*/, namespace: "file-url" }, async (one) => {
            const data = Buffer.from(await Bun.file(one.path).arrayBuffer());
            const url = `data:application/octet-stream;base64,${data.toString("base64")}`;
            return { contents: `export default ${JSON.stringify(url)}` };
          });
        },
      },
    ],
    throw: false,
  });
  if (!built.success) throw new Error(built.logs.map(String).join("\n"));
  return built.outputs[0]!.text();
}

/**
 * Opens the model of a post in a browser of its own, without the site. The page has
 * `createStage`, `shapesOf`, `project`, `check`, `partsOf`, `make` and `scene`. It
 * needs agent-browser.
 */
export async function openModel(
  slug: string,
  [width, height, density]: readonly [number, number, number] = [1340, 900, 1],
) {
  const folder = await mkdtemp(join(tmpdir(), "model-"));
  const session = `model-${process.pid}`;
  const browser = (...args: string[]) =>
    run(["agent-browser", "--session", session, ...args]);
  const close = async () => {
    await browser("close").catch(() => undefined);
    await rm(folder, { recursive: true, force: true });
  };
  try {
    const script = await bundle(slug, folder);
    const page = join(folder, "index.html");
    const css = await Bun.file(join(root, "src/pieces/pieces.css")).text();
    await Bun.write(
      page,
      `<!doctype html><meta charset="utf-8"><title>${slug}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap">
<style>${css}</style>
<style>@font-face { font-family: "Lilex"; font-weight: 100 700; src: url("file://${root}/public/fonts/lilex-variable.woff2") format("woff2"); }</style>
<style>body { margin: 0; background: #fdfdfc; font: 14px/1.4 Inter, sans-serif; }</style>
<body class="pieces"></body>
<script type="module">${script.replaceAll("</script", "<\\/script")}</script>`,
    );
    await browser("set", "viewport", `${width}`, `${height}`, `${density}`);
    await browser("open", `file://${page}`);
    /** Runs a function body in the page, and returns what it returns. */
    const ask = async <T>(body: string): Promise<T> => {
      const answer = await browser(
        "eval",
        `(async () => { try { return JSON.stringify({ ok: await (async () => { ${body} })() }); } catch (error) { return JSON.stringify({ error: String(error?.stack ?? error) }); } })()`,
      );
      const { ok, error } = JSON.parse(JSON.parse(answer.trim())) as {
        ok: T;
        error?: string;
      };
      if (error) throw new Error(error);
      return ok;
    };
    return { browser, ask, close };
  } catch (error) {
    await close();
    throw error;
  }
}
