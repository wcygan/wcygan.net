/** Things with names: what the pointer can find, what each one is, and how the camera looks at it. */
import type { Sight, Visit } from "./director";
import { Vector3, type Camera } from "./math";
import type { LandInfo } from "../pack/land";
import type { Person } from "./people";
import type { Craft, Fleet, Racer } from "./traffic";

export interface Subject extends Visit {
  name: string;
  /** One or two short sentences, true of the real thing. */
  fact: string;
  /** Half its size in metres. */
  size: number;
  craft?: Craft;
  /** Words on its button, for the things listed along the bottom. */
  button?: string;
  /** Easier or harder to pick when several are close together. */
  weight?: number;
  /** Called when someone asks to see it, for things that are in many places. */
  choose?: () => void;
}

const FACTS: Record<string, [name: string, fact: string, distance: number]> = {
  baja: [
    "Baja 236",
    "A 24-foot sport boat with a 7.4-liter V8, modeled from photos of the real one.",
    18,
  ],
  mail: [
    "U.S. Mailboat Walworth",
    "Mail has come by boat here since 1916. A jumper leaps to the pier, swaps the letters and leaps back on; the boat never stops.",
    40,
  ],
  ski: ["Ski boat", "Three on the tube, one on lookout.", 30],
  bowrider: ["Bowrider", "Two on the tube, one on lookout.", 28],
  woodie: [
    "Mahogany runabout",
    "Varnished wood, the old-fashioned way to cross the lake.",
    20,
  ],
  fishing: ["Fishing boat", "Waiting for a bite.", 16],
  pontoon: ["Pontoon boat", "A porch that floats.", 22],
  jetski: ["Jet skis", "One more lap before the sun goes down.", 26],
  kayak: ["Kayaks", "The quiet way along the shore.", 16],
  canoe: ["Canoe", "Two paddles, no hurry.", 16],
  paddleboard: ["Paddleboards", "Standing room only.", 16],
  sail: [
    "Sloop",
    "Back and forth across the breeze, until the wind or the light is gone.",
    30,
  ],
  skier: ["Water skier", "One ski, two hands, and a wake to jump.", 20],
  tube3: ["Tubers", "Three on the tube. Hold on tight.", 20],
  tube2: ["Tubers", "Two on the tube. Hold on tight.", 20],
  A: [
    "A Scow",
    "38 feet long, with a spinnaker of about 1,200 square feet.",
    46,
  ],
  E: ["E Scow", "28 feet of racing scow. The first was built in 1924.", 36],
  C: ["C Scow", "20 feet long, with one big sail.", 30],
  sloop: [
    "On its mooring",
    "A moored boat swings around until its bow faces the wind.",
    26,
  ],
};
/** For those who do something else than others of their kind. */
const OWN: typeof FACTS = {
  "ski-2": ["Ski boat", "One on the ski, one on lookout.", 30],
  runabout: ["Bowrider", "Once more around, just for the wind.", 24],
  launch: [
    "Mahogany launch",
    "Varnished wood, and slow enough to look at the houses.",
    20,
  ],
  committee: [
    "Committee boat",
    "It keeps the time and counts the scows around the marks.",
    22,
  ],
};
const BUTTONS: Record<string, string> = {
  baja: "Baja 236",
  mail: "Mail boat",
  "tube-ski": "Tubers",
  "A-1": "Sailboats",
};
const TALL: Partial<Record<string, number>> = {
  A: 6.6,
  E: 5,
  C: 4.3,
  sail: 5,
  sloop: 3.4,
  mail: 3,
  skier: 1.2,
  tube2: 2,
  tube3: 2,
};

export function subjects(
  land: LandInfo,
  fleet: Fleet,
  strollers: readonly Person[],
): Subject[] {
  const list: Subject[] = [],
    still = (
      id: string,
      name: string,
      fact: string,
      x: number,
      y: number,
      z: number,
      size: number,
      distance: number,
      more: Partial<Subject> = {},
    ) =>
      list.push({
        id,
        name,
        fact,
        where: () => ({ x, y, z }),
        size,
        distance,
        ...more,
      });
  for (const c of fleet.all) {
    const [name, fact, distance] =
        OWN[c.id] ?? FACTS[c.id.startsWith("mooring-") ? "sloop" : c.kind],
      tall = TALL[c.kind] ?? 0.7,
      at = { x: 0, y: 0, z: 0 };
    if ((fleet.rafted as Craft[]).includes(c)) continue;
    list.push({
      id: c.id,
      name,
      fact,
      distance,
      craft: c,
      size: Math.max(c.length / 2, tall),
      where: () => {
        at.x = c.x;
        at.y = c.y + tall * 0.75;
        at.z = c.z;
        return at;
      },
      button: BUTTONS[c.id],
      weight:
        c.kind === "baja" ||
        c.kind === "mail" ||
        c.kind === "skier" ||
        c.kind.startsWith("tube")
          ? 1.35
          : c.id.startsWith("mooring-")
            ? 0.6
            : 1,
    });
  }
  for (const s of fleet.parties) {
    const { id, boats } = s.party;
    still(
      id,
      "At anchor",
      boats.length > 1
        ? "A few boats tied side by side, and everybody in the water."
        : "One anchor, one more swim before dark.",
      0,
      0,
      0,
      4 + boats.length,
      24 + boats.length * 3,
      {
        where: () => ({ x: s.x, y: 0.8, z: s.z + 3 }),
        turn: Math.PI + 0.75,
        weight: 1.2,
        button: id === "cove" ? "Swimmers" : undefined,
      },
    );
  }
  still(
    "beach",
    "Williams Bay beach",
    "Sand, shade and two swim piers, at the head of the bay.",
    205,
    1,
    -540,
    34,
    44,
    { turn: 0.45, button: "Beach" },
  );
  {
    // Whoever is walking past the beach just now.
    let who = strollers[0];
    const at = { x: 0, y: 0, z: 0 },
      far = (p: Person) =>
        Math.hypot(p.x - 214, p.z + 566) + (p.hidden ? 1e4 : 0);
    still(
      "path",
      "Shore Path",
      "A public footpath around the whole lake, past every lawn and pier.",
      0,
      0,
      0,
      1.2,
      19,
      {
        turn: 0.85,
        button: "Shore Path",
        choose: () => {
          who = strollers.reduce((a, b) => (far(b) < far(a) ? b : a));
        },
        where: () => {
          at.x = who.x;
          at.y = who.y + 1.1;
          at.z = who.z;
          return at;
        },
      },
    );
  }
  still(
    "village",
    "Village pier",
    "The public pier at the head of the bay. Bring a fishing rod.",
    78,
    1.5,
    -500,
    14,
    60,
    { turn: 0.5 },
  );
  const [x, y, z] = land.yerkes;
  still(
    "yerkes",
    "Yerkes Observatory",
    "Its 40-inch refractor, opened in 1897, is the largest lens telescope ever used for astronomical research.",
    x,
    y + 10,
    z,
    38,
    230,
    { turn: 2.5, button: "Observatory" },
  );
  // Along the bottom in this order.
  const order = [
      "baja",
      "mail",
      "cove",
      "tube-ski",
      "A-1",
      "beach",
      "path",
      "yerkes",
    ],
    place = (s: Subject) => (order.indexOf(s.id) + 99) % 99;
  return list.sort((a, b) => place(a) - place(b));
}

/** What the camera likes to have behind the Baja. */
export function sights(
  { mail, racers, courses, laps, parties }: Fleet,
  land: LandInfo,
): Sight[] {
  const at = { x: 0, z: 0 },
    middle = (of: Racer[]) => () =>
      [
        of.reduce((n, r) => n + r.x, 0) / of.length,
        of.reduce((n, r) => n + r.z, 0) / of.length,
      ] as const,
    moving = (id: string, worth: number, wide = 8): Sight => {
      const b = laps.find((l) => l.id === id)!;
      return {
        id,
        worth,
        far: 380,
        wide,
        at: (soon) => {
          b.route.at(b.s + b.speed * soon, at);
          return [at.x, at.z];
        },
      };
    };
  return [
    ...parties.map((s) => ({
      id: s.party.id,
      worth: 1,
      far: 420,
      wide: 12,
      at: () => [s.x, s.z] as const,
    })),
    {
      ...moving("mail", 1.1, 14),
      far: 420,
      at: (soon) => {
        mail.route.at(mail.s + mail.speed * soon, at);
        return [at.x, at.z];
      },
    },
    ...["ski", "family", "ski-2"].map((id) => moving(id, 0.7)),
    ...["sail-1", "sail-2"].map((id) => moving(id, 0.6, 5)),
    ...courses.map((c, i) => ({
      id: `race-${i + 1}`,
      worth: 0.9,
      far: 1100,
      wide: 40,
      at: middle(racers.filter((r) => r.course === c)),
    })),
    { id: "beach", worth: 0.7, far: 420, at: () => [205, -545] },
    { id: "marina", worth: 0.4, far: 380, at: () => [450, -455] },
    { id: "village", worth: 0.5, far: 380, at: () => [78, -500] },
    {
      id: "yerkes",
      worth: 0.5,
      far: 2600,
      at: () => [land.yerkes[0], land.yerkes[2]],
    },
  ];
}

/** Finds the subject nearest the pointer, in pixels, favoring small and near things over big and far ones. */
export class Finder {
  private readonly v = new Vector3();
  constructor(readonly all: Subject[]) {}

  find(
    px: number,
    py: number,
    camera: Camera,
    width: number,
    height: number,
    slack: number,
    current?: Subject | null,
  ): Subject | null {
    const { v } = this,
      one = (height * camera.lens) / 2;
    let best: Subject | null = null,
      score = 1;
    for (const s of this.all) {
      const w = s.where();
      v.set(w.x, w.y, w.z);
      const distance = v.distanceTo(camera.position);
      if (distance > 700 && s.id !== "yerkes") continue;
      camera.see(v);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const x = (v.x * 0.5 + 0.5) * width,
        y = (0.5 - v.y * 0.5) * height,
        r = (s.size * one) / distance,
        reach = Math.max(r * 1.05, slack) * (s === current ? 1.25 : 1),
        d = Math.hypot(px - x, (py - y) * 1.15) / reach;
      const k = (d * (1 + r / 400)) / (s.weight ?? 1);
      if (d < 1 && k < score) {
        score = k;
        best = s;
      }
    }
    return best;
  }
}
