/**
 * Draws the still pictures of the film with the film itself: the first live picture of every beginning, which stands in until that one is there, a blurred one that is part
 * of the page, and the picture that shared links show. Run it after any change to how the film looks when it begins, or the picture will jump there:
 *
 *   bun scripts/film/stills.ts
 *
 * It needs Google Chrome, which it runs out of sight.
 */
import type { ChildProcess } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  findChrome,
  navigate,
  serve,
  startBrowser,
} from "../benchmark-browser";
import { blur } from "./blur";
import type { Instant, Shape, Stills } from "./stills-page";

const FOLDER = "src/home/film/stills",
  BLURRED = "src/home/film/blur.avif",
  TOPS = "src/home/film/blur.json",
  SHARED = "public/home/share.jpg";
/** Height in pixels of the finished stills, and how closely each shape keeps to what was drawn. */
const SIZES: Record<Shape, { high: number; quality: number }> = {
  tall: { high: 1280, quality: 40 },
  wide: { high: 1600, quality: 30 },
};
/** What the shared picture shows. */
const MOMENT: Instant = [7, 46, 62];

const bytes = (url: string) => Buffer.from(url.split(",", 2)[1], "base64"),
  programs: ChildProcess[] = [],
  folder = await mkdtemp(join(tmpdir(), "film-stills-"));
try {
  const [url, { browser, connection: page }] = await Promise.all([
    serve(process.cwd(), programs),
    startBrowser(await findChrome(), folder),
  ]);
  programs.push(browser);
  await page.call("Page.enable");
  await page.call("Emulation.setDeviceMetricsOverride", {
    width: 1500,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  });
  // The page that shows a picture belongs to the site too, and has no code of its own that could get in the way.
  await navigate(page, `${url}favicon.ico`);
  const count = await page.evaluate<number>(
      `import("/scripts/film/stills-page.ts").then(() => stills.count)`,
    ),
    saved: Promise<[shape: Shape, size: number]>[] = [];
  for (let n = 0; n < count; n++) {
    const drawn = await page.evaluate<Awaited<ReturnType<Stills["still"]>>>(
      `stills.still(${n}, 800)`,
    );
    for (const [shape, { high, quality }] of Object.entries(SIZES) as [
      Shape,
      { high: number; quality: number },
    ][])
      saved.push(
        sharp(bytes(drawn[shape]))
          .removeAlpha()
          .resize({ height: high, kernel: "lanczos3" })
          .avif({ quality, effort: 6, chromaSubsampling: "4:2:0" })
          .toFile(join(FOLDER, `${String(n).padStart(2, "0")}-${shape}.avif`))
          .then(({ size }) => {
            if (size < 8_000) throw new Error(`Still ${n} is empty.`);
            return [shape, size];
          }),
      );
  }
  const all = await Promise.all(saved);
  for (const shape of Object.keys(SIZES)) {
    const sizes = all
      .filter(([s]) => s === shape)
      .map(([, size]) => Math.round(size / 1000));
    console.log(
      `${sizes.length} ${shape} stills of ${Math.min(...sizes)} to ${Math.max(...sizes)} kB`,
    );
  }
  console.log(
    `The blurred ones have ${await blur(FOLDER, BLURRED, TOPS)} bytes`,
  );
  const shared = await sharp(
    bytes(
      await page.evaluate<string>(
        `stills.moment(${JSON.stringify(MOMENT)}, 1200, 630)`,
      ),
    ),
  )
    .removeAlpha()
    .resize(1200, 630)
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  await writeFile(SHARED, shared);
  console.log(`The shared picture has ${Math.round(shared.length / 1000)} kB`);
} finally {
  for (const program of programs) program.kill("SIGKILL");
  await Promise.all(
    programs.map(
      (p) =>
        p.exitCode !== null ||
        p.signalCode !== null ||
        new Promise((done) => p.once("exit", done)),
    ),
  );
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
