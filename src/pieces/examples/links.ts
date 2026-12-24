/** Pictures of what leads to what. */
import {
  captioned,
  named,
  page,
  path,
  region,
  ring,
  table,
  tree,
} from "../patterns";
import {
  cloud,
  column,
  database,
  gone,
  grid,
  home,
  link,
  machine,
  move,
  note,
  onPhone,
  phone,
  place,
  px,
  reach,
  record,
  request,
  robot,
  row,
  screen,
  state,
  tunnel,
  union,
  type Box,
  type Group,
  type Scene,
  type Value,
} from "../scene";
import { space } from "../tokens";
import { pair } from "./order";

/** Kubernetes in the Basement: the route one request takes. */
export const route: Scene = () => {
  const outside = [
    [screen("", { id: "browser" }), "Browser"],
    [cloud("", { id: "edge" }), "Cloudflare"],
  ] as const;
  const inside = [
    [tunnel({ id: "tunnel" }), "Tunnel"],
    [machine("", { id: "gateway" }), "Envoy"],
    [machine("", { id: "echo" }), "echo"],
  ] as const;
  const gap = space.link;
  const across = captioned(onPhone() ? inside : [...outside, ...inside], {
    gap,
  });
  const [left, top, right] = reach(across, "tunnel");
  const [, y0, x1, y1] = reach(across, "gateway", "echo");
  const door = (left + right) / 2;
  const go = (from: string, to: string, down = false) =>
    link(from, to, {
      paint: "follow",
      exit: down ? "bottom" : "right",
      enter: down ? "top" : "left",
    });
  // On a phone, down the page to the door of the house, and then across.
  let y = top;
  const above = onPhone()
    ? [...outside].reverse().map(([g, name]) => {
        const deep = g.box[3] - g.box[1];
        y -= gap + deep;
        return place(named(g, name), door, y + deep / 2);
      })
    : [];
  // The tunnel goes through the wall, so its mouth is outside.
  const pad = 0.16;
  const wall = door + 0.3;
  return union(
    home(
      { items: [], box: [wall + pad, y0, x1 + 0.1, y1], mid: across.mid },
      pad,
    ),
    across,
    ...above,
    go("browser", "edge", onPhone()),
    go("edge", "tunnel", onPhone()),
    go("tunnel", "gateway"),
    go("gateway", "echo"),
  );
};

/** Remote Workspace: two ways to reach the same session. */
export const routes: Scene = () => {
  const small = onPhone();
  const beside = 1.02;
  const ways: readonly (readonly Group[])[] = [
    [
      named(phone({ id: "a1" }), "ChatGPT", 0.72),
      named(cloud("", { id: "a2", w: 1.7 }), "OpenAI", beside),
      named(robot({ id: "a3", w: 1.3 }), "Dot", 0.88),
    ],
    [
      named(phone({ id: "b1" }), "Rex", 0.72),
      named(cloud("", { id: "b2", w: 1.7 }), "Tailscale", beside),
      named(machine("", { id: "b3", w: 1.44 }), "Rex server", 0.92),
    ],
  ];
  const session = screen("session", { id: "session", paint: "follow", w: 2.1 });
  const next = small
    ? ({ exit: "bottom", enter: "top" } as const)
    : ({ exit: "right", enter: "left" } as const);
  const gap = 1.4;
  const down = (): Group => {
    const both = row(
      ways.map((way) => column(way, { gap: 0.7, align: "middle" })),
      { gap: 0.5 },
    );
    // Halfway between the two, so the lines from both sides meet above it.
    const [left, , right, bottom] = reach(both, "a3", "b3");
    const middle = (left + right) / 2;
    const deep = session.box[3] - session.box[1];
    return union(both, place(session, middle, bottom + gap + deep / 2));
  };
  const laid = small
    ? down()
    : row([grid(ways, { gap: [space.link, 0.4], align: "middle" }), session], {
        gap,
      });
  return union(
    laid,
    ...["a", "b"].flatMap((way) => [
      link(`${way}1`, `${way}2`, next),
      link(`${way}2`, `${way}3`, next),
      link(`${way}3`, "session", { ...next, paint: "follow" }),
    ]),
  );
};

/** Database Indexing: two pages lead to one row. */
export const lookup: Scene = () => {
  const row = (key: string, name: string, hot = false): Value => ({
    cells: [key, name].map((text) => ({ text, w: 0 })),
    ...(hot ? { paint: "follow" as const } : {}),
  });
  const leaf = (id: string, rows: readonly Value[], followed = false) => ({
    node: page(rows, { id }),
    followed,
  });
  return tree(
    {
      node: page([["4", "7"]], { id: "root" }),
      children: [
        leaf("a", [row("1", "Liam"), row("2", "Ava"), row("3", "Noah")]),
        leaf("b", [row("4", "Emma"), row("5", "Oliver"), row("6", "Mia")]),
        leaf(
          "c",
          [row("7", "Leo"), row("8", "Isla"), row("9", "Zoe", true)],
          true,
        ),
      ],
    },
    { across: 0.3 },
  );
};

/** Fanout: one request reaches seven services. */
export const spread: Scene = () => {
  const node = (id: string) => machine(id, { id, w: 1.28 });
  const leaf = (id: string) => ({ node: node(id), followed: true });
  return tree(
    {
      node: node("A"),
      children: [
        { node: node("B"), followed: true, children: [leaf("D"), leaf("E")] },
        { node: node("C"), followed: true, children: [leaf("F"), leaf("G")] },
      ],
    },
    { across: 0.5 },
  );
};

/** An order's life: the piece can only move along a line. */
export const states: Scene = () => {
  const spot = (name: string, id: string, here = false) =>
    state(name, { id, w: 2.4, ...(here ? { paint: "follow" } : gone) });
  const main = [
    spot("Pending", "pending"),
    spot("Processing", "processing", true),
    spot("Shipped", "shipped"),
    spot("Delivered", "delivered"),
  ];
  const side = [spot("Cancelled", "cancelled"), spot("Refunded", "refunded")];
  const down = onPhone();
  const laid = down
    ? grid(
        [[main[0]!, side[0]!], [main[1]!, side[1]!], [main[2]!], [main[3]!]],
        { gap: space.link },
      )
    : grid([main, side], { gap: space.link });
  const next = down
    ? ({ exit: "bottom", enter: "top" } as const)
    : ({ exit: "right", enter: "left" } as const);
  const out = down
    ? ({ exit: "right", enter: "left" } as const)
    : ({ exit: "bottom", enter: "top" } as const);
  return union(
    laid,
    link("pending", "processing", next),
    link("processing", "shipped", next),
    link("shipped", "delivered", next),
    link("pending", "cancelled", out),
    link("processing", "refunded", out),
  );
};

/** Reconciliation: check, repair, and check again. */
export const cycle: Scene = () =>
  ring([
    { words: ["Compare", "the data"] },
    { words: ["List what", "differs"] },
    { words: ["Repair", "only those"], paint: "follow" },
    { words: ["Wait", "an hour"] },
  ]);

/** Distributed Transactions: nobody can go on without the one that is gone. */
export const stuck: Scene = () => {
  const all = pair(gone, (name) => ({
    value: { text: name === "A" ? "800" : "300" },
    lock: { paint: "follow" },
  }));
  const [, y0, x1, y1] = reach(all, "head");
  const silent = {
    exit: "bottom",
    enter: "top",
    bend: 0.24,
    dashed: true,
  } as const;
  return union(
    all,
    move(note("no answer", { quiet: true }), x1 + px(12), (y0 + y1) / 2),
    link("head", "A", silent),
    link("head", "B", silent),
  );
};

/** Git: histories that split and join. */
export const branches: Scene = () => {
  const phone = onPhone();
  const step = phone ? 1.35 : 1.9;
  const [main, dev, feature] = [0, 1.25, 2.5];
  const x = (i: number) => (phone ? 0 : 2.3) + 0.3 + i * step;
  const dot = (
    i: number,
    y: number,
    paint: "machine" | "second" | "follow",
    id: string,
  ) => place(request("", { id, paint }), x(i), y);
  const join = (
    from: string,
    to: string,
    paint: "machine" | "second" | "follow",
    o = {},
  ) => link(from, to, { paint, arrow: false, weight: 2, ...o });
  const names = phone
    ? null
    : [
        ["main", main],
        ["develop", dev],
        ["feature", feature],
      ].map(([t, y]) =>
        move(note(t as string, { mono: true }), 0, y as number),
      );
  return union(
    dot(0, main, "machine", "m0"),
    dot(5, main, "machine", "m5"),
    dot(1, dev, "second", "d1"),
    dot(4, dev, "second", "d4"),
    dot(2, feature, "follow", "f2"),
    dot(3, feature, "follow", "f3"),
    join("m0", "m5", "machine"),
    join("m0", "d1", "second", { exit: "bottom", enter: "left" }),
    join("d1", "d4", "second"),
    join("d1", "f2", "follow", { exit: "bottom", enter: "left" }),
    join("f2", "f3", "follow"),
    join("f3", "d4", "follow", { exit: "right", enter: "bottom" }),
    join("d4", "m5", "second", { exit: "right", enter: "bottom" }),
    ...(names ?? []),
    place(note("released", { align: "middle" }), x(5), main - px(26)),
  );
};

/** Tables that point at each other: follow one key. */
export const tables: Scene = () => {
  const users = table("users", [
    ["id", "4", { paint: "follow", id: "user" }],
    ["name", "Ava"],
    ["city", "Oslo"],
  ]);
  const posts = table("posts", [
    ["id", "17", { id: "post", paint: "second" }],
    ["user_id", "4", { paint: "follow", id: "author" }],
    ["title", "Hi"],
  ]);
  const comments = table("comments", [
    ["id", "90"],
    ["post_id", "17", { id: "on", paint: "second" }],
    ["text", "Yes!"],
  ]);
  if (onPhone())
    return union(
      column([row([users, posts], { gap: 1 }), comments], {
        gap: 0.7,
        align: "end",
      }),
      link("author", "user", { paint: "follow", exit: "left", enter: "right" }),
      link("on", "post", {
        paint: "second",
        exit: "right",
        enter: "right",
        bend: 0.35,
      }),
    );
  return union(
    row([users, posts, comments], { gap: 1.15 }),
    link("author", "user", { paint: "follow", exit: "left", enter: "right" }),
    link("on", "post", { paint: "second", exit: "left", enter: "right" }),
  );
};

/** The Big Database at Work: what sits inside what. */
export const regions: Scene = () => {
  const phone = onPhone();
  const one = (name: string) => {
    const copy = (i: number) =>
      database("R", { id: `${name}${i}`, w: 0.94, h: 0.3 });
    const inside = column(
      [
        database("P", { id: name, paint: "follow", w: 1.3 }),
        row([copy(1), copy(2)], { gap: 0.3 }),
      ],
      { align: "middle", gap: space.link },
    );
    const down = { exit: "bottom", enter: "top" } as const;
    return union(
      region(phone ? name : `Region ${name}`, inside, phone ? 0.24 : 0.42),
      link(name, `${name}1`, down),
      link(name, `${name}2`, down),
    );
  };
  return row([one("A"), one("B"), one("C")], { gap: phone ? 0.24 : 0.5 });
};
