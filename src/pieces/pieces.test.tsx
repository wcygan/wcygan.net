import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Button,
  Chip,
  Choice,
  Contents,
  database,
  field,
  follow,
  grid,
  link,
  list,
  machine,
  Moments,
  note,
  Picture,
  reach,
  record,
  row,
  Slider,
  Switch,
  union,
  type Piece,
  type Scene,
} from ".";
import { draw, fit } from "./draw";
import {
  MachinesDown,
  SendRequest,
  ShardKey,
  Timeout,
} from "./examples/what-if";
import { between, lasts } from "./motion";
import { on } from "./scene";
import { textWidth } from "./text";

const flat = { view: "flat", width: 644, unit: 44 } as const;
const drawn = (scene: Scene, view: "flat" | "tilted" = "flat") =>
  fit([scene], { view, key: "t" }).drawings[0]!.svg;
const pieces = (scene: Scene) =>
  on(flat, scene).items.filter((i): i is Piece => i.kind === "piece");

describe("measuring text without a browser", () => {
  // Widths in Chrome with the fonts the site loads.
  it.each([
    ["Your code", 13, 500, false, 63.1],
    ["Worker 2 carries on", 13, 500, false, 122.4],
    ["Set up the subscription", 13, 600, false, 145.5],
    ["300 ms without a heartbeat", 13, 500, false, 171.4],
    ["98.7%", 28, 600, false, 87.8],
    ["1,000,000", 13, 400, true, 70.2],
  ])("measures %s", (text, size, weight, mono, real) => {
    const guess = textWidth(text, size, { weight, mono });
    expect(Math.abs(guess - real) / real).toBeLessThan(0.025);
  });
});

describe("laying out a scene", () => {
  it("lines up columns from row to row", () => {
    const [, first, , second] = pieces(() =>
      grid([
        [machine("A"), list(["x"])],
        [machine("Long name", { w: 3 }), list(["y"])],
      ]),
    ).filter((p) => p.paint !== "record");
    expect(first!.x - first!.w / 2).toBeCloseTo(second!.x - second!.w / 2);
  });
  it("gives neighbors in a list the width of the widest", () => {
    const [, ...rows] = pieces(() =>
      list(["a", "something longer"], { down: true }),
    );
    expect(rows[0]!.w).toBe(rows[1]!.w);
  });
  it("draws an empty place for a missing value", () => {
    const [, one, gone] = pieces(() => list([1, null]));
    expect(one!.missing).toBeFalsy();
    expect(gone!.missing).toBe(true);
  });
  it("draws an empty board for an empty list", () => {
    const empty = pieces(() => list([]));
    expect(empty).toHaveLength(1);
    expect(empty[0]).toMatchObject({ paint: "board" });
    expect(empty[0]!.w).toBeGreaterThan(1);
    expect(drawn(() => row([machine("A"), list([])]))).not.toContain("NaN");
  });
  it.each(["v7", "reconciled", "reconciled 2026-12-23"])(
    "leaves the same room around %s",
    (text) => {
      const [value] = pieces(() => record(text));
      const [name] = pieces(() => record({ text, name: true }));
      const room = (p: Piece, weight: number, mono: boolean) =>
        (p.w * flat.unit - textWidth(text, 14, { mono, weight })) / 2;
      expect(room(value!, 500, true)).toBeGreaterThanOrEqual(7.9);
      expect(room(name!, 600, false)).toBeGreaterThanOrEqual(7.9);
    },
  );
  it("widens a record to hold a long name", () => {
    const name =
      "a customer name that is exactly sixty characters long, really";
    const [p] = pieces(() => record({ text: name, name: true }));
    expect(p!.w * flat.unit).toBeGreaterThan(textWidth(name, 13));
  });
  it("says which piece it could not find", () => {
    expect(() => on(flat, () => reach(row([machine("A")]), "b"))).toThrow(
      '"b"',
    );
    expect(() =>
      drawn(() => union(machine("A", { id: "a" }), link("a", "b"))),
    ).toThrow('"b"');
  });
});

describe("drawing", () => {
  const two: Scene = () => row([machine("A"), database("B")]);
  it("draws the same scene the same way every time", () => {
    expect(drawn(two)).toBe(drawn(two));
  });
  it("shows sides only when tilted", () => {
    expect(drawn(two)).not.toContain("linearGradient");
    expect(drawn(two, "tilted")).toContain("linearGradient");
  });
  it("never lets two pictures on a page share an id", () => {
    const ids = (key: string) =>
      [...fit([two], { key }).drawings[0]!.svg.matchAll(/ id="([^"]+)"/g)].map(
        (m) => m[1],
      );
    const [a, b] = [ids("k1"), ids("k11")];
    expect(a.length).toBeGreaterThan(2);
    expect(a.filter((id) => b.includes(id))).toEqual([]);
  });
  it("describes repeated pieces once", () => {
    const size = (n: number) => drawn(() => field(n, n)).length;
    expect(size(30)).toBeLessThan(size(10) * 4);
  });
  it("tells two outlines apart that begin at the same corner", () => {
    const outline = (last: number) =>
      record("", {
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, last],
        ],
      });
    const forms = (scene: Scene) => drawn(scene).match(/<g id=/g)!.length;
    expect(forms(() => row([outline(1), outline(1)]))).toBe(1);
    expect(forms(() => row([outline(1), outline(0.5)]))).toBe(2);
  });
  it("escapes what it prints", () => {
    const svg = drawn(() => row([note("a < b & c"), record('"<i>"')]));
    expect(svg).toContain("a &lt; b &amp; c");
    expect(svg).not.toContain("<i>");
  });
});

describe("moving from one moment to the next", () => {
  const scene =
    (at: number, extra = false): Scene =>
    () =>
      row([
        record(1, { id: "one", x: at }),
        ...(extra ? [record(follow(2, { id: "two" }))] : []),
      ]);
  const [from, to] = [on(flat, scene(0)), on(flat, scene(0, true))];
  it("starts at the first and ends at the last", () => {
    const svg = (g: typeof from) =>
      draw(g, { view: "flat", unit: 44, key: "t", box: [0, 0, 9, 9] }).svg;
    expect(svg(between(from, to, 0))).toBe(svg(from));
    expect(svg(between(from, to, lasts(from, to)))).toBe(svg(to));
  });
  it("lets something new fall into place", () => {
    const halfway = between(from, to, 120).items.find((i) => i.id === "two");
    expect((halfway as Piece).z).toBeGreaterThan(0);
    expect(halfway!.opacity).toBeGreaterThan(0);
    expect(halfway!.opacity).toBeLessThan(1);
  });
});

describe("components", () => {
  const scene: Scene = () => list([1, follow(2)]);
  const none = () => {};
  it("sends a desktop and a phone picture, both with a description", () => {
    const html = renderToStaticMarkup(<Picture scene={scene} label="Two." />);
    expect(html.match(/role="img" aria-label="Two\."/g)).toHaveLength(2);
    expect(html).toContain("pieces-wide");
    expect(html).toContain("pieces-narrow");
    expect(html).toContain('data-graphic-frame="bare"');
    expect(html).not.toContain("data-graphic-stage");
  });
  it("marks one stage when a picture has controls", () => {
    const html = renderToStaticMarkup(
      <Picture scene={scene} label="Two.">
        <Button>Send</Button>
      </Picture>,
    );
    expect(html).toContain('data-graphic-frame="workbench"');
    expect(html.match(/data-graphic-stage/g)).toHaveLength(1);
  });
  it("reads out a picture that can change, once", () => {
    const html = renderToStaticMarkup(
      <Picture scene={scene} label="Two.">
        <Button>Send</Button>
      </Picture>,
    );
    expect(html).toContain('aria-live="polite">Two.</p>');
    expect(html).not.toContain('role="img"');
  });
  it("keeps its size whatever a control shows", () => {
    const states: Scene[] = [1, 4].map((n) => () => field(n, n));
    const sizes = states.map((one) => {
      const html = renderToStaticMarkup(
        <Picture scene={one} room={states} label="Waiting." />,
      );
      return [...html.matchAll(/<svg[^>]* width="(\d+)" height="(\d+)"/g)]
        .map((m) => `${m[1]} by ${m[2]}`)
        .join();
    });
    expect(sizes[0]).toBe(sizes[1]);
  });
  it("shows an answer before anything is pressed", () => {
    const html = renderToStaticMarkup(
      <>
        <MachinesDown />
        <Timeout />
        <ShardKey />
        <SendRequest send={async () => 84} />
      </>,
    );
    expect(html).toContain("the write is safe");
    expect(html).toContain("300 milliseconds after the last heartbeat");
    expect(html).toContain("one shard of three");
    expect(html).toContain("Send a request");
  });
  it("puts each moment after the sentence that explains it", () => {
    const html = renderToStaticMarkup(
      <Moments
        scenes={[scene, scene]}
        steps={[
          { says: "First.", label: "One." },
          { says: "Then.", label: "Two." },
        ]}
      />,
    );
    expect(html.indexOf("First.")).toBeLessThan(html.indexOf("One."));
    expect(html.indexOf("One.")).toBeLessThan(html.indexOf("Then."));
  });
  it("keeps a working button reachable by keyboard", () => {
    const html = renderToStaticMarkup(<Button working>Checking…</Button>);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toMatch(/ disabled/);
  });
  it("builds controls from native inputs", () => {
    const html = renderToStaticMarkup(
      <>
        <Switch label="Index" on onChange={none} />
        <Choice label="Down" value={1} options={[0, 1]} onChange={none} />
        <Slider
          label="Copies"
          value={3}
          min={1}
          max={5}
          write={(v) => `${v} of 5`}
          onChange={none}
        />
      </>,
    );
    expect(html).toContain('role="switch"');
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toContain("<legend>Down</legend>");
    expect(html).toContain('aria-valuetext="3 of 5"');
  });
  it("marks the section the reader has reached", () => {
    const html = renderToStaticMarkup(
      <Contents
        items={[
          { id: "one", title: "One" },
          { id: "two", title: "Two" },
        ]}
        current="two"
      />,
    );
    expect(html.match(/aria-current="location"/g)).toHaveLength(1);
    expect(html).toMatch(/href="#two" aria-current="location"/);
  });
  it("gives a chip the outline from the picture, and keeps its text real", () => {
    const html = renderToStaticMarkup(<Chip shape="hexagon">C</Chip>);
    expect(html).toContain('data-paint="machine"');
    expect(html).toMatch(/>C<\/span><svg aria-hidden="true"[^>]*><path /);
  });
  it("widens a chip to hold a long name", () => {
    const wide = (name: string) => {
      const chip = <Chip shape="hexagon">{name}</Chip>;
      const [, w] = renderToStaticMarkup(chip).match(/ width="([\d.]+)em"/)!;
      return Number(w) * 14;
    };
    const name = "Payments reconciliation";
    expect(wide(name)).toBeGreaterThan(textWidth(name, 14, { weight: 600 }));
    expect(wide(name)).toBeGreaterThan(wide("C") * 2);
  });
  it("prints a value on a ticket and a name on a window", () => {
    const html = (shape: "ticket" | "window") =>
      renderToStaticMarkup(<Chip shape={shape}>7</Chip>);
    expect(html("ticket")).toContain("data-value");
    expect(html("window")).not.toContain("data-value");
  });
  it("says what a picture is, since no word fits on it", () => {
    const html = renderToStaticMarkup(<Chip shape="robot" label="a robot" />);
    expect(html).toContain('role="img" aria-label="a robot"');
    // @ts-expect-error A robot without a label says nothing to a screen reader.
    renderToStaticMarkup(<Chip shape="robot" />);
  });
  it("names an empty chip", () => {
    const html = renderToStaticMarkup(<Chip missing label="nothing yet" />);
    expect(html).toContain('aria-label="nothing yet"');
  });
});
