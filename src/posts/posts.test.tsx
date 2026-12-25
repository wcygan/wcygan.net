/** @vitest-environment jsdom */
import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { cleanup, fireEvent, render } from "@testing-library/react";
import sharp from "sharp";
import type { ComponentType } from "react";
import { MeshBasicMaterial } from "three";
import { describe, expect, it, vi } from "vitest";
import { parseFrontmatter } from "~/lib/sitemap/generators";
import type { PictureProps } from "~/pieces";
import type { Machine, ModelProps } from "~/pieces/model";
import { assemble } from "~/pieces/model/bench";
import { boundsOf, createRig } from "~/pieces/model/rig";
import { decode, type ModelShapes } from "~/pieces/model/unpack";
import { project } from "~/pieces/model/view";
import { checkLayout, checkLines, lay, type Case } from "~/pieces/testing";

type AnyModel = ModelProps<Machine<unknown>>;
type ModelShown = { model: AnyModel; now: unknown; says: string };
type Shown = { picture: PictureProps } | ModelShown;

/** What the pictures and models on a page were asked to show. */
const shown = vi.hoisted(() => [] as Shown[]);
vi.mock("~/pieces/Picture", () => ({
  Picture: (props: PictureProps) => {
    shown.push({ picture: props });
    return (
      <>
        {props.label}
        {props.children}
      </>
    );
  },
}));
/** As for a reader who wants less movement: every change is there at once. */
vi.mock("~/pieces/model/Model", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    Model: (props: AnyModel) => {
      const { machine } = props;
      machine.onWake(() => machine.settle());
      const now = useSyncExternalStore(machine.subscribe, machine.now) as never;
      shown.push({ model: props, now, says: props.scene.says(now) });
      return (
        <>
          {JSON.stringify(now)}
          {props.children(now)}
        </>
      );
    },
  };
});
// Nobody answers a real request while the tests run.
vi.stubGlobal("fetch", () => new Promise(() => {}));

const files = readdirSync(import.meta.dirname);
const posts = files
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => ({
    slug: file.replace(".mdx", ""),
    text: readFileSync(`${import.meta.dirname}/${file}`, "utf8"),
  }));
const tested = (slug: string) =>
  files.includes(`${slug}.test.tsx`)
    ? readFileSync(`${import.meta.dirname}/${slug}.test.tsx`, "utf8")
    : "";
const drawings = Object.entries(
  import.meta.glob<Record<string, unknown>>(["./*.tsx", "!./*.test.tsx"], {
    eager: true,
  }),
)
  .flatMap(([file, parts]) =>
    Object.entries(parts).map(([name, Drawing]) => ({
      slug: file.slice(2).replace(".tsx", ""),
      name,
      Drawing: Drawing as ComponentType,
    })),
  )
  // One that is neither a picture nor a model has a test of its own.
  .filter(({ slug, name }) => !tested(slug).includes(`<${name} `));

/**
 * Uses every control, to see everything a reader can see. It does so again from
 * the start with each control first, because some changes can't be undone.
 */
function statesOf(Drawing: ComponentType): Shown[] {
  const states: Shown[] = [];
  const been = new Set<string>();
  let starts = 1;
  for (let start = 0; start < starts; start += 1) {
    // Something that counts up has no last state.
    const most = been.size + 60;
    const { container } = render(<Drawing />);
    const controls = () => [
      ...container.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
        "input, button",
      ),
    ];
    const use = (i: number) => {
      const control = controls()[i];
      if (control instanceof HTMLInputElement && control.type === "range") {
        const [min, max, step] = [control.min, control.max, control.step || 1];
        for (let v = Number(min); v <= Number(max); v += Number(step)) {
          fireEvent.change(controls()[i]!, { target: { value: v } });
          look();
        }
      } else if (control) {
        fireEvent.click(control);
        look();
      }
    };
    const look = () => {
      const now = controls().map((c) =>
        "checked" in c ? `${c.checked} ${c.value}` : c.textContent,
      );
      const key = [container.textContent, ...now].join();
      if (been.has(key) || been.size > most) return;
      been.add(key);
      states.push(shown.at(-1)!);
      controls().forEach((_, i) => use(i));
    };
    if (start) use(start);
    else {
      starts = controls().length;
      look();
    }
    cleanup();
  }
  return states;
}
const scenesOf = ({ scene, room = [] }: PictureProps) => [
  ...new Set([...(typeof scene === "function" ? [scene] : scene), ...room]),
];
const all = drawings.map(({ slug, name, Drawing }) => ({
  slug,
  name,
  states: statesOf(Drawing),
}));
const pictures = all.flatMap(({ states, ...drawing }) => {
  const own = states.flatMap((s) => ("picture" in s ? [s.picture] : []));
  return own.length ? [{ ...drawing, states: own }] : [];
});
const models = all.flatMap(({ states, ...drawing }) => {
  const own = states.flatMap((s) => ("model" in s ? [s] : []));
  return own.length ? [{ ...drawing, states: own, ...own[0]!.model }] : [];
});
const cases = pictures.flatMap(({ slug, name, states }) =>
  (["wide", "narrow"] as const).map(
    (size): Case => ({
      id: `${name} in ${slug}`,
      size,
      scenes: [...new Set(states.flatMap(scenesOf))],
      view: states[0]?.view,
      largest: states[0]?.largest,
    }),
  ),
);

checkLayout(cases);
checkLines(cases);

describe.each(all)("$name in $slug", ({ slug, name, states }) => {
  it("is in its post", () => {
    const { text } = posts.find((post) => post.slug === slug)!;
    expect(text).toContain(`<${name}`);
  });
  it("says what it shows, in every state", () => {
    const labels = states.map((s) =>
      "picture" in s ? s.picture.label : s.model.scene.label,
    );
    for (const label of new Set(labels)) {
      expect(label.length).toBeGreaterThan(30);
      expect(label).toMatch(/\.$/);
    }
  });
});

describe.each(pictures)("$name in $slug", ({ states }) => {
  it("keeps its size whatever the reader does", () => {
    for (const size of ["wide", "narrow"] as const) {
      const sizes = states.map((state) => {
        const { width, height } = lay({
          id: "",
          size,
          scenes: scenesOf(state),
          view: state.view,
          largest: state.largest,
        });
        return `${width} by ${height}`;
      });
      expect(new Set(sizes).size).toBe(1);
    }
  });
});

/** The parts of a model: those its post makes, and those from its file. */
function shapesOf(
  slug: string,
  { url, build }: AnyModel["scene"],
): ModelShapes {
  const made = assemble(build ?? (() => {}));
  if (!url) return made;
  const file = readFileSync(`${import.meta.dirname}/${slug}.model.bin`);
  expect(file.length).toBeLessThan(150_000);
  const { joints, parts } = decode(new Uint8Array(gunzipSync(file)).buffer);
  return {
    joints: { ...joints, ...made.joints },
    parts: [...parts, ...made.parts],
    prints: made.prints,
  };
}

describe.each(models)("$name in $slug", ({ slug, states, scene, still }) => {
  const [width, height] = scene.size;
  const shapes = shapesOf(slug, scene);
  const start = () => {
    const Again = drawings.find((d) => d.slug === slug)!.Drawing;
    render(<Again />);
    const { machine } = (shown.at(-1) as ModelShown).model;
    cleanup();
    return machine;
  };

  it("has a still picture of the same shape", async () => {
    expect(still).toContain(`${slug}.still`);
    const picture = `${import.meta.dirname}/${slug}.still.webp`;
    const size = await sharp(picture).metadata();
    expect(size.width / size.height).toBeCloseTo(width / height, 2);
    expect(size.width).toBeGreaterThanOrEqual(2 * width);
  });
  it("has its names inside the picture", () => {
    for (const { at } of scene.names) {
      const [x, y] = project(scene.view, width / height, at);
      expect(Math.min(x * width, width - x * width)).toBeGreaterThan(24);
      expect(y * height).toBeGreaterThan(18);
      expect(y * height).toBeLessThan(height);
    }
  });
  it("is quick to draw, and has every part that a reader can use", () => {
    let triangles = 0;
    for (const part of shapes.parts) {
      const points = part.positions.length / 3;
      triangles += part.corners.length / 3;
      expect(part.corners.every((corner) => corner < points)).toBe(true);
      expect(part.positions.every((v) => Math.abs(v) < 500)).toBe(true);
      for (let i = 0; i < part.normals.length; i += 3)
        if (Math.abs(Math.hypot(...part.normals.subarray(i, i + 3)) - 1) > 1e-3)
          throw new Error("A part has a corner that faces nowhere");
    }
    expect(triangles).toBeLessThan(120_000);
    expect(shapes.parts.length).toBeLessThan(120);
    const moving = new Set(shapes.parts.map(({ joint }) => joint));
    for (const [name, { on }] of Object.entries(shapes.joints))
      if (moving.has(name)) moving.add(on);
    for (const name of Object.keys({
      ...scene.press,
      ...scene.pull,
      ...scene.twist,
    })) {
      expect(shapes.joints).toHaveProperty(name);
      expect(moving).toContain(name);
    }
  });
  it("stays in its picture and on its desk, and always comes to rest", () => {
    const machine = start();
    const { rig, model } = createRig(shapes, () => new MeshBasicMaterial());
    const place = scene.set(rig, machine);
    const look = () => {
      place();
      const { left, right, top, bottom, low } = boundsOf(
        model,
        scene.view,
        width / height,
        400,
      );
      expect(Math.min(left, 1 - right, top, 1 - bottom)).toBeGreaterThan(0);
      expect(low).toBeGreaterThan(-0.8);
    };
    const rest = () => {
      let seconds = 0;
      look();
      while (machine.step(0.1)) {
        look();
        expect((seconds += 0.1)).toBeLessThan(40);
      }
      look();
    };
    machine.arrive();
    rest();
    const uses = Object.values(scene.press);
    for (const press of [...uses, ...uses.toReversed()]) {
      press(machine as never);
      rest();
    }
  });
  it("says what happened in one or two lines, even on a phone", () => {
    for (const { says } of states) {
      expect(says).toMatch(/^[A-Z0-9].*\.$/);
      expect(says.length).toBeLessThanOrEqual(80);
    }
  });
  it("has controls for all that its parts do", () => {
    const reached = states.map(({ now }) => JSON.stringify(now));
    for (const press of Object.values(scene.press)) {
      const machine = start();
      machine.onWake(() => machine.settle());
      press(machine as never);
      expect(reached).toContain(JSON.stringify(machine.now()));
    }
  });
});

describe.each(posts)("$slug", ({ text }) => {
  const { idea, description } = parseFrontmatter(text)!;
  it("has an idea: one or two short sentences", () => {
    expect(idea).toMatch(/^\S.*[.!?]$/);
    expect((idea as string).length).toBeLessThanOrEqual(100);
  });
  it("has a description of at most eight words", () => {
    expect((description as string).split(" ").length).toBeLessThanOrEqual(8);
    expect(description).not.toMatch(/\.$/);
  });
  it("uses the heading levels in order", () => {
    const body = text.replace(/```[\s\S]*?```/g, "");
    const levels = [...body.matchAll(/^(#+) /gm)].map((m) => m[1]!.length);
    levels.forEach((level, i) => {
      expect(level).toBeGreaterThanOrEqual(2);
      expect(level).toBeLessThanOrEqual((levels[i - 1] ?? 1) + 1);
    });
  });
});
