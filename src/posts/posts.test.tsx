/** @vitest-environment jsdom */
import { readdirSync, readFileSync } from "node:fs";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";
import { parseFrontmatter } from "~/lib/sitemap/generators";
import type { PictureProps } from "~/pieces";
import { checkLayout, checkLines, lay, type Case } from "~/pieces/testing";

/** What the pictures on a page were asked to show. */
const shown = vi.hoisted(() => [] as PictureProps[]);
vi.mock("~/pieces/Picture", () => ({
  Picture: (props: PictureProps) => {
    shown.push(props);
    return (
      <>
        {props.label}
        {props.children}
      </>
    );
  },
}));
// Nobody answers a real request while the tests run.
vi.stubGlobal("fetch", () => new Promise(() => {}));

const files = readdirSync(import.meta.dirname);
const posts = files
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => ({
    slug: file.replace(".mdx", ""),
    text: readFileSync(`${import.meta.dirname}/${file}`, "utf8"),
  }));
const drawings = Object.entries(
  import.meta.glob<Record<string, unknown>>(["./*.tsx", "!./*.test.tsx"], {
    eager: true,
  }),
).flatMap(([file, parts]) =>
  Object.entries(parts).map(([name, Drawing]) => ({
    slug: file.slice(2).replace(".tsx", ""),
    name,
    Drawing: Drawing as ComponentType,
  })),
);

/** Uses every control, to see every picture a reader can see. */
function statesOf(Drawing: ComponentType): PictureProps[] {
  const states: PictureProps[] = [];
  const { container } = render(<Drawing />);
  const controls = () => [
    ...container.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
      "input, button",
    ),
  ];
  const been = new Set<string>();
  const look = () => {
    const now = controls().map((c) =>
      "checked" in c ? `${c.checked} ${c.value}` : c.textContent,
    );
    const key = [container.textContent, ...now].join();
    if (been.has(key) || been.size > 60) return;
    been.add(key);
    states.push(shown.at(-1)!);
    controls().forEach((_, i) => {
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
    });
  };
  look();
  cleanup();
  return states;
}
const scenesOf = ({ scene, room = [] }: PictureProps) => [
  ...new Set([...(typeof scene === "function" ? [scene] : scene), ...room]),
];
const all = drawings.map((drawing) => ({
  ...drawing,
  states: statesOf(drawing.Drawing),
}));
const cases = all.flatMap(({ slug, name, states }) =>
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
    const labels = new Set(states.map(({ label }) => label));
    for (const label of labels) {
      expect(label.length).toBeGreaterThan(30);
      expect(label).toMatch(/\.$/);
    }
  });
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
