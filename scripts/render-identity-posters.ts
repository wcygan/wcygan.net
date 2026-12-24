import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    base: { type: "string", default: "https://wcygan.localhost" },
    output: { type: "string", default: "public/identity-card" },
    seconds: { type: "string", default: "0" },
    size: { type: "string", default: "600" },
    help: { type: "boolean", short: "h" },
  },
});

if (values.help) {
  console.log(
    "Usage: bun scripts/render-identity-posters.ts [--base URL] [--output DIR] [--seconds N] [--size PX]\n" +
      "Start the blog with just dev first. Requires the agent-browser and cwebp CLIs.\n" +
      "Renders each homepage model's still image from the live scene. Leave --seconds\n" +
      "at 0 for the images the site serves; other times preview the motion.",
  );
  process.exit(0);
}

const output = resolve(values.output);
await mkdir(output, { recursive: true });
const scratch = await mkdtemp(join(tmpdir(), "identity-posters-"));
const session = `identity-posters-${process.pid}`;

async function run(command: string[]) {
  const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`${command[0]} failed: ${stderr || stdout}`);
  return stdout;
}

const browser = (...args: string[]) =>
  run(["agent-browser", "--session", session, ...args]);

try {
  await browser("open", values.base);
  // The first import can make Vite bundle Three.js and reload the page.
  await browser(
    "eval",
    'import("/src/components/identity-models/scene.ts").then(() => new Promise((done) => setTimeout(done, 1500)))',
  ).catch(() => undefined);
  for (const id of ["github", "linkedin", "projects"]) {
    const result = await browser(
      "eval",
      `import("/src/components/identity-models/scene.ts").then((scene) => scene.renderStill(${JSON.stringify(id)}, ${Number(values.size)}, ${Number(values.seconds)}))`,
    );
    const encoded = result.match(
      /data:image\/png;base64,([A-Za-z0-9+/=]+)/,
    )?.[1];
    if (!encoded)
      throw new Error(`No image for ${id}: ${result.slice(0, 200)}`);
    const png = join(scratch, `${id}.png`);
    const webp = join(output, `${id}-model.webp`);
    await writeFile(png, Buffer.from(encoded, "base64"));
    await run([
      "cwebp",
      "-quiet",
      "-q",
      "80",
      "-alpha_q",
      "100",
      png,
      "-o",
      webp,
    ]);
    console.log(webp);
  }
} finally {
  await browser("close").catch(() => undefined);
}
