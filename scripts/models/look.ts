/**
 * Shows a model at several moments on one sheet, with its names and its sentence,
 * as large as in the post. Use it while you build one.
 *
 *   bun scripts/models/look.ts replication --out look.png "one.write()@0.5" "@2"
 *
 * The first picture is always how the page opens. Each argument after that is one
 * more picture: what is done to the machine, then @ and how many seconds pass.
 *
 *   --view '{"turn":40,"lean":50}'  looks from somewhere else
 *   --wide 342                      as wide as on a phone
 *   --sharp 2                       twice as many pixels, to see details
 *   --columns 3                     how many pictures are side by side
 *
 * It also says what the model costs, whether it leaves its picture, and which parts
 * run into each other or touch nothing. An axle in its hole may do so; look at each.
 */
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { openModel } from "./browser";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    out: { type: "string" },
    view: { type: "string", default: "{}" },
    wide: { type: "string", default: "644" },
    sharp: { type: "string", default: "1" },
    columns: { type: "string", default: "2" },
  },
});
const [slug, ...moments] = positionals;
if (!slug || !values.out) {
  console.error(
    'Usage: bun scripts/models/look.ts SLUG --out FILE.png ["does@seconds"...]',
  );
  process.exit(1);
}
const steps = ["@0", ...moments].map((moment) => {
  const at = moment.lastIndexOf("@");
  if (at < 0) throw new Error(`"${moment}" needs @ and a number of seconds`);
  return { does: moment.slice(0, at), seconds: Number(moment.slice(at + 1)) };
});
const [wide, sharp] = [Number(values.wide), Number(values.sharp)];
const columns = Math.min(Number(values.columns), steps.length);

const { browser, ask, close } = await openModel(slug, [
  columns * (wide + 24) + 24,
  300,
  sharp,
]);
try {
  const said = await ask<{ lines: string[]; cost: string }>(`
    const steps = [${steps.map(({ does, seconds }) => `{ does: (one) => { ${does} }, text: ${JSON.stringify(does)}, seconds: ${seconds} }`).join(",")}];
    const wide = ${wide};
    const [width, height] = scene.size;
    const aspect = width / height;
    const view = { ...scene.view, ...${values.view} };
    const canvas = document.createElement("canvas");
    const stage = createStage(canvas, await shapesOf(scene), view);
    const one = make();
    let events = 0;
    one.onWake?.(() => { events += 1; });
    const place = scene.set(stage.rig, one);
    stage.resize(wide, wide / aspect, ${sharp} * 2);
    await stage.prepare();
    document.body.style.cssText += "display:grid;grid-template-columns:repeat(${columns}, " + wide + "px);gap:24px;padding:24px";
    const lines = [];
    const parts = scene.build ? partsOf(scene.build) : [];
    let passed = 0;
    for (const { does, text, seconds } of steps) {
      does(one);
      let moving = false;
      for (let t = 0; t < seconds - 1e-9; t += 1 / 60) moving = one.step(Math.min(1 / 60, seconds - t));
      passed += seconds;
      place();
      stage.draw();
      const now = one.now();
      const says = scene.says(now);
      const out = stage.bounds(aspect);
      const off = [];
      if (out.left < 0.004) off.push("left");
      if (out.right > 0.996) off.push("right");
      if (out.top < 0.004) off.push("top");
      if (out.bottom > 0.996) off.push("bottom");
      const percent = (v) => Math.round(v * 100);
      const { runs, floats } = check(parts, stage.where);
      lines.push(
        (text || "(waits)") + " @" + passed.toFixed(2) + " s" + (moving ? ", still moving" : "") + "\\n    " + says + "\\n    " + JSON.stringify(now) +
        "\\n    in the picture: " + percent(out.left) + "–" + percent(out.right) + "% across, " + percent(out.top) + "–" + percent(out.bottom) + "% down" +
        (off.length ? "  <-- LEAVES THE PICTURE at the " + off.join(" and ") : "") + (out.low < -0.6 ? "  <-- " + (-out.low).toFixed(1) + " mm BELOW THE DESK" : "") +
        runs.map((run) => "\\n    runs into each other: " + run).join("") +
        (moving ? "" : floats.map((part) => "\\n    touches nothing: " + part).join(""))
      );
      const figure = document.createElement("figure");
      figure.className = "pieces-picture pieces-model";
      figure.dataset.model = "live";
      figure.style.cssText = "margin:0;width:" + wide + "px";
      const frame = document.createElement("div");
      frame.className = "pieces-stage";
      frame.style.cssText = "margin:0;width:" + wide + "px;aspect-ratio:" + width + "/" + height;
      const image = new Image();
      image.src = canvas.toDataURL("image/png");
      await image.decode();
      image.style.visibility = "visible";
      frame.append(image);
      for (const name of scene.names) {
        const [x, y] = project(view, aspect, name.at);
        const label = document.createElement("span");
        label.className = "pieces-name";
        label.textContent = name.text;
        label.style.left = x * 100 + "%";
        label.style.top = y * 100 + "%";
        frame.append(label);
      }
      const line = document.createElement("p");
      line.className = "pieces-now";
      line.textContent = says;
      const note = document.createElement("small");
      note.style.color = "#8a8a84";
      note.textContent = (text || "waits") + " · " + passed.toFixed(2) + " s";
      figure.append(note, frame, line);
      document.body.append(figure);
    }
    const { calls, triangles } = stage.cost();
    stage.dispose();
    return { lines, cost: triangles + " triangles and " + calls + " draws for each picture, with its shadows" };`);
  const out = resolve(values.out);
  await browser("screenshot", "--full", out);
  said.lines.forEach((line, i) => console.log(`${i + 1}. ${line}`));
  console.log(said.cost);
  console.log(out);
} finally {
  await close();
}
