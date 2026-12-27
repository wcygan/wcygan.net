import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { idleToesTheme } from "~/lib/syntax/idle-toes-theme";
import {
  code,
  gold,
  ground,
  lineIn,
  materials,
  missing,
  page,
  radius,
  rhythm,
  systems,
  textIn,
  type Paint,
} from "./tokens";

const css = readFileSync(new URL("./pieces.css", import.meta.url), "utf8");
const inCss = (name: string) =>
  new RegExp(`--pieces-${name}:\\s*([^;]+);`).exec(css)?.[1];

const light = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
};
const paints = Object.keys(materials) as Paint[];

describe("one set of values", () => {
  it("gives the stylesheet the same colors as the pictures", () => {
    const known: Record<string, string> = {
      ...page,
      page: page.ground,
      ...Object.fromEntries(
        paints.flatMap((paint) => {
          const { face, edge, dark } = materials[paint];
          return [
            [paint, face],
            [`${paint}-edge`, edge],
            [`${paint}-side`, dark],
          ];
        }),
      ),
      gold: gold.face,
      "gold-edge": gold.edge,
      missing: missing.face,
      "missing-edge": missing.edge,
      area: ground.area,
      code: code.ground,
      "code-follow": code.follow,
      ...Object.fromEntries(
        Object.entries(systems).flatMap(([kind, { line, ground }]) => [
          [kind, line],
          [`${kind}-ground`, ground],
        ]),
      ),
    };
    const colors = [...css.matchAll(/--pieces-([\w-]+): (#\w{6});/g)];
    expect(colors.length).toBeGreaterThan(15);
    for (const [, name, value] of colors)
      expect(value, name).toBe(known[name!]);
  });

  it("defines nothing that it does not use", () => {
    const names = [...css.matchAll(/^ {2}(--pieces-[\w-]+):/gm)];
    expect(names.length).toBeGreaterThan(30);
    for (const [, name] of names) expect(css).toContain(`var(${name})`);
  });

  it("gives the stylesheet the same spaces and corners", () => {
    for (const [name, pixels] of Object.entries(rhythm))
      expect(inCss(`space-${name}`), name).toBe(`${pixels}px`);
    for (const [name, pixels] of Object.entries(radius))
      expect(inCss(`radius-${name}`), name).toBe(`${pixels}px`);
  });

  it("sets nothing apart by a distance of its own", () => {
    const own = [...css.matchAll(/margin(?:-top|-block)?:([^;]+);/g)]
      .flatMap((m) => m[1]!.match(/(?<![\w.-])\d+px/g) ?? [])
      .map((v) => parseInt(v, 10))
      .filter((v) => v > rhythm.heading);
    expect(own).toEqual([]);
  });
});

describe("contrast", () => {
  it("keeps what is printed on a piece readable", () => {
    for (const paint of paints)
      expect(
        contrast(materials[paint].print, materials[paint].face),
        paint,
      ).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps code readable, also on the line it points at", () => {
    const used = new Set(
      idleToesTheme.settings.flatMap(({ settings }) =>
        settings.foreground ? [settings.foreground.toLowerCase()] : [],
      ),
    );
    expect(used.size).toBeGreaterThan(5);
    for (const color of used) {
      const shown =
        (code.instead as Readonly<Record<string, string>>)[color] ?? color;
      for (const under of [code.ground, code.follow])
        expect(contrast(shown, under), `${color} on ${under}`).toBeGreaterThan(
          4.5,
        );
    }
    // The stylesheet makes the same exchanges, in both ways a color is written.
    for (const [from, to] of Object.entries(code.instead)) {
      const rgb = [1, 3, 5].map((i) => parseInt(from.slice(i, i + 2), 16));
      const rule = css
        .split("}")
        .find((r) => r.includes(from) && r.includes(`color: ${to} !important`));
      expect(rule, from).toContain(`rgb(${rgb.join(", ")})`);
    }
  });

  it("keeps text beside a piece readable on every ground", () => {
    for (const on of [page.ground, ground.area, materials.board.face]) {
      for (const paint of paints)
        expect(
          contrast(textIn(paint), on),
          `${paint} on ${on}`,
        ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(page.quiet, on), on).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps edges and lines visible on the page", () => {
    for (const paint of paints) {
      if (paint === "board") continue;
      expect(
        contrast(materials[paint].edge, page.ground),
        `${paint} edge`,
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(lineIn(paint), page.ground),
        `${paint} line`,
      ).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(missing.edge, page.ground)).toBeGreaterThanOrEqual(3);
  });
  it("keeps the outline and the name of a service visible", () => {
    for (const [kind, { line, ground }] of Object.entries(systems)) {
      for (const on of [page.ground, ground])
        expect(contrast(line, on), `${kind} on ${on}`).toBeGreaterThanOrEqual(
          3,
        );
      expect(contrast(page.ink, ground), kind).toBeGreaterThanOrEqual(4.5);
    }
  });
});
