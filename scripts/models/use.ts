/**
 * Uses the model of a post the way a reader does: its controls, its parts, a phone,
 * and less movement. It says what happened, and what is wrong.
 *
 *   bun scripts/models/use.ts replication --base http://wcygan.localhost --out FOLDER
 *
 * It needs the site and agent-browser. FOLDER gets two sheets of pictures for each
 * post, SLUG.wide.png and SLUG.phone.png.
 */
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { run } from "./browser";

const { values, positionals: slugs } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    base: { type: "string", default: "http://wcygan.localhost" },
    out: { type: "string" },
  },
});
if (!slugs.length || !values.out) {
  console.error(
    "Usage: bun scripts/models/use.ts SLUG... --base URL --out FOLDER",
  );
  process.exit(1);
}
const folder = resolve(values.out);
await mkdir(folder, { recursive: true });

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Seen {
  /** Every sentence it said, in order. */
  said: string[];
  seconds: number;
  rests: boolean;
  figure: Box;
  /** Where the controls are, from the top left of the figure. */
  places: string;
  wide: number;
  outside: string[];
}
interface Shot {
  file: string;
  box: Box;
  text: string;
}

let sessions = 0;
async function visit(
  slug: string,
  [width, height, density]: readonly [number, number, number],
  calm = false,
) {
  sessions += 1;
  const session = `use-${process.pid}-${sessions}`;
  const browser = (...args: string[]) =>
    run(["agent-browser", "--session", session, ...args]);
  const ask = async <T>(body: string): Promise<T> => {
    const answer = await browser(
      "eval",
      `(async () => { const figure = document.querySelector(".pieces-model"); ${body} })()`,
    );
    return JSON.parse(answer.trim()) as T;
  };
  const close = () => browser("close").catch(() => "");

  await browser("set", "viewport", `${width}`, `${height}`, `${density}`);
  await browser("open", "about:blank");
  await browser("set", "media", "light", calm ? "reduced-motion" : "no-preference"); // prettier-ignore
  await browser("open", `${values.base}/${slug}`);
  const live = await ask<string>(`
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    for (let i = 0; i < 100 && document.readyState !== "complete"; i += 1) await wait(100);
    await document.fonts.ready;
    let model = document.querySelector(".pieces-model");
    for (let i = 0; i < 30 && !model; i += 1) {
      await wait(100);
      model = document.querySelector(".pieces-model");
    }
    if (!model) return "none";
    for (let i = 0; i < 90; i += 1) {
      // The page may have made it again while it started.
      model = document.querySelector(".pieces-model") ?? model;
      const { top, bottom } = model.getBoundingClientRect();
      if (Math.abs(top + bottom - innerHeight) > 80)
        model.scrollIntoView({ block: "center", behavior: "instant" });
      if (i > 3 && model.dataset.model !== "still") break;
      await wait(100);
    }
    // It asks for another picture for as long as something moves.
    const ask = window.requestAnimationFrame;
    window.drawn = 0;
    window.requestAnimationFrame = (next) => {
      window.drawn = performance.now();
      return ask.call(window, next);
    };
    return model.dataset.model;`);

  /** Waits until nothing moves any more. */
  const rest = () =>
    ask<Seen>(`
    const said = [];
    const start = performance.now();
    let [last, since, rests] = ["", start, true];
    for (;;) {
      const now = figure.querySelector(".pieces-now")?.textContent ?? "";
      if (now !== said.at(-1)) said.push(now);
      const state = now + figure.querySelector(".pieces-controls")?.innerHTML;
      const time = performance.now();
      if (state !== last) [last, since] = [state, time];
      since = Math.max(since, window.drawn);
      if (time - since > 250 && time - start > 350) break;
      if (time - start > 22000) { rests = false; break; }
      await new Promise((done) => setTimeout(done, 40));
    }
    const box = ({ x, y, width, height }) => ({ x, y, width, height });
    const at = figure.getBoundingClientRect();
    const stage = figure.querySelector(".pieces-stage").getBoundingClientRect();
    return {
      said,
      seconds: (since - start) / 1000,
      rests,
      figure: box(at),
      places: [...figure.querySelectorAll(".pieces-controls > *")].map((one) => {
        const r = one.getBoundingClientRect();
        return Math.round(r.x - at.x) + "," + Math.round(r.y - at.y);
      }).join(" "),
      wide: document.documentElement.scrollWidth - innerWidth,
      outside: [...figure.querySelectorAll(".pieces-name")].filter((name) => {
        const r = name.getBoundingClientRect();
        return r.left < stage.left - 1 || r.right > stage.right + 1 || r.top < stage.top - 8;
      }).map((name) => name.textContent),
    };`);
  const press = async (
    x: number,
    y: number,
    to?: readonly [number, number],
  ) => {
    const [px, py] = [Math.round(x), Math.round(y)];
    await browser("mouse", "move", `${px}`, `${py}`);
    await browser("mouse", "down");
    if (to)
      for (let i = 1; i <= 6; i += 1)
        await browser(
          "mouse",
          "move",
          `${Math.round(px + (to[0] * i) / 6)}`,
          `${Math.round(py + (to[1] * i) / 6)}`,
        );
    await browser("mouse", "up");
  };
  const shoot = async (name: string, box: Box, text: string): Promise<Shot> => {
    const file = join(folder, `.${slug}.${name}.png`);
    await browser("screenshot", file);
    return { file, box, text };
  };
  const errors = async () => {
    const [a, b] = await Promise.all([browser("errors"), browser("console")]);
    return [...a.split("\n"), ...b.split("\n").filter((l) => /error/i.test(l))]
      .map((line) => line.trim())
      .filter((line) => line && !/^no (page )?errors/i.test(line))
      .filter((line) => !/favicon|\[vite\]|download the react/i.test(line));
  };
  return { browser, ask, close, live, rest, press, shoot, errors };
}
type Visit = Awaited<ReturnType<typeof visit>>;

interface Control {
  name: string;
  x: number;
  y: number;
  small: boolean;
  slider: boolean;
}
/** Whether controls are somewhere else. A button that is down is a bit lower. */
const moved = (a: Seen, b: Seen) => {
  const [from, to] = [a, b].map(({ places }) =>
    places.split(/[ ,]/).map(Number),
  );
  return (
    from!.length === to!.length &&
    from!.some((at, i) => Math.abs(at - to![i]!) > 4)
  );
};
/** Everything a reader can press below the model, now. */
const controls = ({ ask }: Visit) =>
  ask<Control[]>(`
    return [...figure.querySelectorAll(".pieces-controls :is(button, .pieces-switch, .pieces-choice label, .pieces-slider input)")]
      .map((one) => {
        const r = one.getBoundingClientRect();
        const slider = one.matches("input");
        const input = one.querySelector("input");
        return {
          name: (slider ? one.closest(".pieces-slider").querySelector("label").textContent : one.textContent) +
            (input?.role === "switch" ? (input.checked ? " (on)" : " (off)") : ""),
          x: r.x + r.width / 2, y: r.y + r.height / 2,
          small: r.height < 43.5 || r.width < 43.5, slider,
        };
      });`);

/** Where a pointer finds something to press or pull on the model itself. */
const partsOf = ({ ask }: Visit) =>
  ask<[number, number][]>(`
    const canvas = figure.querySelector("canvas");
    const r = canvas.getBoundingClientRect();
    const [across, down] = [Math.round(r.width / 9), Math.round(r.height / 9)];
    const hits = new Set();
    for (let row = 0; row < down; row += 1)
      for (let column = 0; column < across; column += 1) {
        canvas.dispatchEvent(new PointerEvent("pointermove", {
          pointerId: 99, pointerType: "mouse", bubbles: true,
          clientX: r.x + ((column + 0.5) / across) * r.width,
          clientY: r.y + ((row + 0.5) / down) * r.height,
        }));
        if (canvas.style.cursor === "pointer") hits.add(row * 1000 + column);
      }
    canvas.style.cursor = "";
    const groups = [];
    while (hits.size) {
      const group = [];
      const next = [hits.values().next().value];
      hits.delete(next[0]);
      while (next.length) {
        const cell = next.pop();
        group.push(cell);
        for (const by of [1, -1, 1000, -1000, 1001, 999, -999, -1001])
          if (hits.delete(cell + by)) next.push(cell + by);
      }
      const mean = (of) => group.reduce((sum, cell) => sum + of(cell), 0) / group.length;
      const [x, y] = [mean((c) => c % 1000), mean((c) => Math.floor(c / 1000))];
      const far = (c) => Math.hypot((c % 1000) - x, Math.floor(c / 1000) - y);
      const middle = group.reduce((a, b) => (far(b) < far(a) ? b : a));
      groups.push([
        r.x + ((middle % 1000 + 0.5) / across) * r.width,
        r.y + ((Math.floor(middle / 1000) + 0.5) / down) * r.height,
      ]);
    }
    return groups;`);

async function sheet(slug: string, name: string, shots: Shot[], wide: number) {
  const page = join(await mkdtemp(join(tmpdir(), "use-")), "sheet.html");
  const columns = Math.min(shots.length, wide > 500 ? 2 : 4);
  const cells = shots.map(({ file, box, text }) => {
    const [x, y] = [box.x - 24, box.y - 12];
    return `<figure><small>${text.replaceAll("<", "&lt;")}</small><div style="width:${wide}px;height:${Math.round(box.height + 24)}px;overflow:hidden;position:relative"><img src="file://${file}" style="position:absolute;left:${-x}px;top:${-y}px;width:var(--page)"></div></figure>`;
  });
  await Bun.write(
    page,
    `<!doctype html><meta charset="utf-8"><style>body{--page:${wide > 500 ? 1100 : 390}px;margin:0;padding:16px;display:grid;grid-template-columns:repeat(${columns},${wide}px);gap:20px;background:#fff;font:13px/1.4 system-ui}figure{margin:0}small{display:block;color:#666;margin-bottom:4px;min-height:2.8em}div{outline:1px solid #eee}</style>${cells.join("")}`,
  );
  const session = `use-${process.pid}-${slug}-${name}`;
  const browser = (...args: string[]) =>
    run(["agent-browser", "--session", session, ...args]);
  try {
    await browser("set", "viewport", `${columns * (wide + 20) + 12}`, "600");
    await browser("open", `file://${page}`);
    await browser("screenshot", "--full", join(folder, `${slug}.${name}.png`));
  } finally {
    await browser("close").catch(() => "");
    await run(["rm", "-f", ...shots.map(({ file }) => file)]);
  }
}

async function use(slug: string) {
  const lines: string[] = [];
  const wrong: string[] = [];
  const say = (name: string, { said, seconds, rests }: Seen) =>
    lines.push(
      `  ${name}: ${said.map((one) => `“${one}”`).join(" → ")}  (${seconds.toFixed(1)} s)${rests ? "" : "  NEVER RESTS"}`,
    );

  const wide = async () => {
    const page = await visit(slug, [1100, 1000, 1]);
    const shots: Shot[] = [];
    try {
      if (page.live !== "live")
        return wrong.push(`it isn't live: ${page.live}`);
      const first = await page.rest();
      say("arrives", first);
      shots.push(await page.shoot("wide0", first.figure, `arrives: ${first.said.at(-1)}`)); // prettier-ignore
      const check = (name: string, seen: Seen) => {
        if (moved(first, seen))
          wrong.push(`the controls moved after “${name}”: ${first.places} → ${seen.places}`); // prettier-ignore
        if (Math.abs(seen.figure.height - first.figure.height) > 1)
          wrong.push(`the figure is ${Math.round(seen.figure.height - first.figure.height)} px taller after “${name}”`); // prettier-ignore
        if (!seen.rests) wrong.push(`it never rests after “${name}”`);
      };
      const names = await controls(page);
      for (const { name, small } of names)
        if (small) wrong.push(`“${name}” is smaller than 44 px`);
      for (let turn = 0; turn < 2; turn += 1)
        for (let i = 0; i < names.length; i += 1) {
          const now = (await controls(page))[i];
          if (!now) continue;
          await page.press(now.x, now.y);
          if (now.slider) await page.browser("press", turn ? "Home" : "End");
          const seen = await page.rest();
          say(`control “${now.name}”`, seen);
          check(now.name, seen);
          if (shots.length < 8)
            shots.push(await page.shoot(`wide${shots.length}`, seen.figure, `“${now.name}”: ${seen.said.at(-1)}`)); // prettier-ignore
        }
      const box = (await page.rest()).figure;
      const parts = await partsOf(page);
      if (!parts.length) wrong.push("nothing on the model can be pressed");
      for (const [x, y] of parts) {
        const where = `part at ${Math.round(((x - box.x) / box.width) * 100)}% across, ${Math.round(y - box.y)} px down`; // prettier-ignore
        const looks = () => page.ask<string>(`return figure.querySelector(".pieces-now").textContent + figure.querySelector(".pieces-controls").innerHTML + [...figure.querySelectorAll("input")].map((i) => i.checked + i.value);`); // prettier-ignore
        const before = await looks();
        await page.press(x, y);
        let seen = await page.rest();
        let did = "pressed";
        for (const [dx, dy] of [
          [90, 0],
          [-90, 0],
          [0, 70],
          [0, -70],
        ] as const) {
          if (seen.said.length > 1 || (await looks()) !== before) break;
          await page.press(x, y, [dx, dy]);
          seen = await page.rest();
          did = `pulled ${dx || dy} px ${dx ? "sideways" : "down"}`;
        }
        if (seen.said.length < 2 && (await looks()) === before)
          did = "does nothing now, pressed or pulled";
        say(`${where}, ${did}`, seen);
        check(where, seen);
      }
      const errors = await page.errors();
      if (errors.length)
        wrong.push(`errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      await page.close();
      if (shots.length) await sheet(slug, "wide", shots, 700);
    }
  };

  const phone = async () => {
    const page = await visit(slug, [390, 844, 2]);
    const shots: Shot[] = [];
    try {
      if (page.live !== "live") return;
      const first = await page.rest();
      const small = { ...first.figure, x: 24 };
      shots.push(await page.shoot("phone0", small, `arrives: ${first.said.at(-1)}`)); // prettier-ignore
      const names = await controls(page);
      for (let i = 0; i < names.length; i += 1) {
        const now = (await controls(page))[i];
        if (!now) continue;
        await page.press(now.x, now.y);
        if (now.slider) await page.browser("press", "End");
        const seen = await page.rest();
        if (moved(first, seen))
          wrong.push(`on a phone, the controls moved after “${now.name}”: ${first.places} → ${seen.places}`); // prettier-ignore
        if (shots.length < 4)
          shots.push(await page.shoot(`phone${shots.length}`, { ...seen.figure, x: 24 }, `“${now.name}”: ${seen.said.at(-1)}`)); // prettier-ignore
      }
      for (const width of [360, 390, 700, 1200]) {
        await page.browser("set", "viewport", `${width}`, "844", "2");
        const { wide, outside } = await page.rest();
        if (wide > 0) wrong.push(`at ${width} px, the page is ${wide} px too wide`); // prettier-ignore
        if (outside.length) wrong.push(`at ${width} px, a name leaves the picture: ${outside.join(", ")}`); // prettier-ignore
      }
    } finally {
      await page.close();
      if (shots.length) await sheet(slug, "phone", shots, 390);
    }
  };

  const calm = async () => {
    const page = await visit(slug, [1100, 1000, 1], true);
    try {
      if (page.live !== "live") return;
      const first = await page.rest();
      lines.push(`  with less movement, it waits at: “${first.said.at(-1)}”`);
      if (first.said.length > 1)
        wrong.push(`with less movement, it moves by itself: ${first.said.join(" → ")}`); // prettier-ignore
      for (const [i, { slider }] of (await controls(page)).entries()) {
        const now = (await controls(page))[i];
        if (!now) continue;
        await page.press(now.x, now.y);
        if (slider) await page.browser("press", "End");
        const { said, seconds } = await page.rest();
        if (seconds > 0.35)
          wrong.push(`with less movement, “${now.name}” takes ${seconds.toFixed(1)} s: ${said.join(" → ")}`); // prettier-ignore
      }
    } finally {
      await page.close();
    }
  };

  const done = await Promise.allSettled([wide(), phone(), calm()]);
  for (const one of done)
    if (one.status === "rejected") wrong.push(`the check broke: ${one.reason}`);
  console.log(
    `\n${slug}\n${lines.join("\n")}\n${wrong.length ? wrong.map((one) => `  WRONG: ${one}`).join("\n") : "  Nothing wrong was found."}\n  ${join(folder, slug)}.wide.png, .phone.png`,
  );
  return wrong.length;
}

const waiting = [...slugs];
let failed = 0;
await Promise.all(
  Array.from({ length: Math.min(4, slugs.length) }, async () => {
    for (let slug = waiting.shift(); slug; slug = waiting.shift())
      failed += await use(slug);
  }),
);
process.exit(failed ? 1 : 0);
