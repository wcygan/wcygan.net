/**
 * Renders the picture a post shows until its 3D model is ready, from the model
 * itself, so that nothing jumps when one takes the place of the other.
 *
 *   bun scripts/models/still.ts replication
 *
 * Run it again after every change to how the model looks as the page opens. It
 * needs agent-browser and cwebp, but not the site.
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openModel, run } from "./browser";

const slugs = Bun.argv.slice(2);
if (!slugs.length) {
  console.error("Usage: bun scripts/models/still.ts SLUG...");
  process.exit(1);
}
for (const slug of slugs) {
  const { ask, close } = await openModel(slug);
  try {
    const image = await ask<string>(`
      const canvas = document.createElement("canvas");
      const stage = createStage(canvas, await shapesOf(scene), scene.view);
      const place = scene.set(stage.rig, make());
      stage.resize(...scene.size, 2);
      await stage.prepare();
      place();
      stage.draw();
      return canvas.toDataURL("image/png");`);
    const png = join(await mkdtemp(join(tmpdir(), "still-")), `${slug}.png`);
    await Bun.write(png, Buffer.from(image.split(",")[1]!, "base64"));
    const webp = `src/posts/${slug}.still.webp`;
    await run(["cwebp", "-quiet", "-q", "82", "-m", "6", png, "-o", webp]);
    console.log(`${webp}: ${(Bun.file(webp).size / 1024).toFixed(1)} KB`);
  } finally {
    await close();
  }
}
