/**
 * Geneva Lake on a July evening, following a boat across it. No React in here: `BayView.tsx` gives it a canvas
 * and passes on what people do. Nothing touches `window` until `start` runs, so pages can be rendered on a server.
 */
import { FrameBudget } from "../draw/budget";
import { FIRST, ON } from "../draw/codes";
import { UpperEdge } from "../draw/edge";
import type { Kindled, Recipe } from "../draw/kindle";
import { lateRecipes } from "../draw/late";
import { Painter, type Moment } from "../draw/painter";
import { View } from "../draw/view";
import type { Loading } from "../load/index";
import type { JobName, Parts } from "../load/make";
import { OPENINGS, beginning, cloudsAt } from "../openings";
import { Anchored } from "./anchored";
import { Blocks } from "./blocks";
import { HARBOR } from "./cast";
import { Cloth } from "./cloth";
import { Copies } from "./copies";
import { Director } from "./director";
import { FleetView } from "./fleet";
import { DETAIL, mulberry } from "./kit";
import { MailJumper } from "./mail";
import { Vector3 } from "./math";
import type { Detail } from "../readings";
import { Beat, Pace, Screen, rungs, turnsFor60, type Rung } from "./pace";
import { Crowd } from "./people";
import { Waters } from "./places";
import { CELL } from "./prints";
import { Shore } from "./shore";
import { Finder, sights, subjects, type Subject } from "./subjects";
import { HEAD_START, TALL, makeFleet, type Craft, type Fleet } from "./traffic";
import { Trees, type TreeDetail } from "./trees";
import { Glare, Mirror, Sunlight } from "./views";
import { HullFoam, Spray, Wakes } from "./wakes";
import { Fish, Gulls } from "./wild";
import { Wind } from "./wind";

export interface Spot {
  id: string;
  name: string;
  fact: string;
}
export interface Listing {
  id: string;
  button: string;
}

export interface Options {
  /** Resolves once the still is on the screen. Nothing may stop the page before that. */
  shown: Promise<void>;
  /** A canvas that nothing has drawn in yet, and its shaders, which may still be on the way. Closing the scene uses both up. */
  gl: WebGL2RenderingContext;
  kindled: Kindled;
  /** Those shaders. */
  shaders: readonly Recipe[];
  canvas: HTMLCanvasElement;
  /** Where the canvas goes with its first picture, and what it fills. Safari would stop the page for one that is there while the graphics card is busy. */
  room: HTMLElement;
  /** Follows the named thing on screen. */
  label: HTMLElement;
  /** The scene's parts, from `load`. They may still be on their way. */
  parts: Loading;
  signal?: AbortSignal;
  /** Which first picture to begin with, below BEGINNINGS. The picture it starts from is always the same, so a still can stand in for it. */
  beginning: number;
  /** Decides where the Baja and the camera go from there. */
  seed: number;
  /** Whether time runs from the start. */
  playing?: boolean;
  /** The thing being pointed at, or just arrived at. */
  onSpot?: (spot: Spot | null) => void;
  /** What the camera stays with: 'baja' unless someone asked to see something else. */
  onFollow?: (id: string) => void;
  /** The color along the upper edge of the picture, several times a second. Only where the film reaches behind the browser's own bars. */
  onSky?: (color: string) => void;
  /** The scene is built, and only waits for the graphics card. */
  onBuilt?: () => void;
  onReady?: (things: Listing[]) => void;
  onPlaying?: (playing: boolean) => void;
  /** The camera has left the place high above the shore where the film begins. */
  onDive?: () => void;
  /** The browser took the graphics away, as it may after a sleep. Start again on a fresh canvas. */
  onLost?: () => void;
}

export interface Scene {
  visit(id: string): void;
  /** Back to following the Baja. */
  home(): void;
  zoom(factor: number): void;
  play(on: boolean): void;
  /** While on, the camera stays where the film begins. After that this changes nothing. */
  wait(on: boolean): void;
  dispose(): void;
  /** For tests and tuning. */
  readonly inspect: Inspect;
}

export interface Inspect {
  painter: Painter;
  director: Director;
  fleet: Fleet;
  crowd: Crowd;
  things: Subject[];
  seed: number;
  stats: () => Detail & Record<string, number>;
  /** Let some seconds pass at once, then draw. */
  step: (seconds: number) => void;
  /** Draw one picture from anywhere. */
  from: (
    eye: [number, number, number],
    to: [number, number, number],
    fov?: number,
  ) => void;
  /** Keep to one level of detail, or let it adapt again. */
  hold: (level: number | null) => void;
  /** Called after each picture with the time it was due, the seconds that passed in it, and the ms since the one before by the browser's clock. */
  watch: ((now: number, dt: number, ms: number) => void) | null;
}

/** From everything on to the least a slow device can manage. `mirror` is the size of the reflection picture. The waves throw it about so much that a larger one looks the same. */
const LEVELS: { mirror: number; shadow: number; trees: TreeDetail }[] = [
  { mirror: 0.36, shadow: 1, trees: { near: 62, reach: 4200 } },
  { mirror: 0.33, shadow: 1, trees: { near: 45, reach: 4200 } },
  { mirror: 0.27, shadow: 2, trees: { near: 28, reach: 2700 } },
  { mirror: 0, shadow: 3, trees: { near: 0, reach: 2200 } },
];
/** On screens with fine dots, this many picture dots per dot of the screen in each direction. With four samples in each of them and a sharper finish, nobody can tell. */
const FINE = 0.75,
  /** How much sharper a picture gets that the browser has to stretch. */
  SHARPEN = 0.12;
/** The most dots of the screen per CSS pixel that count. Phones have three and are held close, so with two everything looks soft there. */
const DOTS = { phone: 3, computer: 2 };
/** Metres to each side that the shadow picture may cover. */
const SHADOWS = [64, 100, 160, 260];
/** How many more copies of each shape than at the start may show at once, for all that comes with the shore. */
const SPARE: Record<string, number> = {
  "harbor-0": 700,
  "harbor-1": 320,
  "harbor-2": 160,
  sloop: 180,
  bowrider: 60,
  dog: 40,
  raft: 30,
  nowake: 24,
  mooring: 40,
};
/** Blocks are fetched for where the boat will be after so many seconds. */
const SOON = 14;
/** Seconds without a touch before the camera leaves something else and returns to the Baja. */
const PATIENCE = 22;
/** Seconds that a resting pointer still points at things, and that a name stays up once the camera is there. */
const POINTING = 2.5,
  NAMED = 5;

/** Remembers when something was done, for measuring. */
const note = (what: string) => performance.mark(`bay ${what}`);
/** Lets the page breathe between heavy steps. A message comes back at once, while browsers hold back timers that follow each other. */
const breathe = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(0);
  });

export async function start(o: Options): Promise<Scene> {
  const { canvas, gl } = o,
    coarse = matchMedia("(pointer: coarse)").matches,
    lost = () => o.onLost?.();
  canvas.addEventListener("webglcontextlost", lost);
  const undo: (() => void)[] = [
    () => {
      canvas.removeEventListener("webglcontextlost", lost);
      o.kindled.snuff();
    },
  ];
  const stop = () => {
    for (const f of undo.splice(0).reverse()) f();
  };
  if (gl.isContextLost()) {
    lost();
    return new Promise(() => {});
  } // it happened before anyone listened
  try {
    return await build(o, coarse, undo, stop);
  } catch (error) {
    stop();
    throw error;
  }
}

async function build(
  o: Options,
  coarse: boolean,
  undo: (() => void)[],
  stop: () => void,
): Promise<Scene> {
  const { signal, seed, canvas, gl } = o,
    pause = async () => {
      await breathe();
      signal?.throwIfAborted();
    },
    { opening, set } = beginning(o.beginning),
    clouds = cloudsAt(o.beginning % OPENINGS.length);
  // While the files load, learn how often the screen can show a picture.
  const screen = new Screen();
  let count = requestAnimationFrame(function tick(now) {
    screen.offer(now);
    count = requestAnimationFrame(tick);
  });
  undo.push(() => cancelAnimationFrame(count));
  // Everything goes to the graphics card as soon as it is here, and the shaders are tried out as soon as they are ready. While the card is busy with that, the page goes on with the scene.
  note("code");
  const painter = new Painter(gl, coarse ? 1024 : 2048),
    edge = new UpperEdge(gl),
    use = async <N extends JobName, T>(
      name: N,
      by: (part: Parts[N]) => T,
      part = o.parts.first(name),
    ) => {
      const p = await part;
      signal?.throwIfAborted();
      note(name);
      return by(p);
    };
  const parts = {
    land: use("land", (p) => p),
    trees: use("trees", (p) => {
      painter.keep(...p.crowns);
      return p;
    }),
    shapes: use("shapes", (p) => {
      painter.setNoise(p.noise);
      painter.setWaves(p.waves);
      painter.setCloth(p.cloth);
      return { ...p, board: painter.photo(p.board) };
    }),
    lite: use("lite", (p) => {
      painter.keep(p.lite);
      return p;
    }),
    far: use("far", (p) => p),
    clouds: use("clouds", (p) => painter.setClouds(p, clouds)),
  };
  const ready = o.shown.then(async () => {
    const programs = await o.kindled.ready();
    note("shaders");
    FIRST.forEach((name, n) => painter.begin(name, programs[n]));
    painter.send();
  });
  for (const p of [ready, ...Object.values(parts)]) p.catch(() => {}); // each is awaited below

  // ---- The world
  // Work on it begins while some of the files are still on their way. Only the blocks close by are left for the end.
  const world = await parts.land,
    waters = new Waters(world.room),
    fleet = makeFleet(waters, world.round, world.lineups[set]),
    { mail } = fleet;
  note("fleet");
  const [{ crowns, leaves }, shapes, baja, far] = await Promise.all([
      parts.trees,
      parts.shapes,
      parts.lite,
      parts.far,
    ]),
    { made } = shapes,
    wind = new Wind(),
    trees = new Trees(painter, crowns),
    copies = new Copies(painter);
  for (const [name, { models }] of Object.entries(made))
    copies.shape(
      name,
      models,
      name === "fish" || name === "gull" || name === "board"
        ? ON.screen
        : name === "spar"
          ? ON.screen | ON.shadow
          : ON.all,
      name === "board" ? shapes.board : undefined,
      SPARE[name],
    );
  copies.shape("baja", [null, null, { body: baja.lite }]);
  for (const name of ["baja-propeller", "baja-wheel"])
    copies.shape(name, [], ON.screen);
  await pause();
  note("shapes there");
  const wakes = new Wakes(painter, 44),
    foam = new HullFoam(painter, 44),
    spray = new Spray(painter),
    cloth = new Cloth(painter),
    crowd = new Crowd(painter, shapes.people),
    shore = new Shore({
      cloth,
      copies,
      crowd,
      spray,
      wind,
      lengths: HARBOR.map((name) => made[name].length),
    });
  /** What can wait. Some of it is done after each picture, so that none is late because of it. */
  const chores: (() => void)[] = [],
    soon = (chore: () => void) => {
      chores.push(chore);
      nudge();
    },
    blocks = new Blocks(
      {
        painter,
        parts: o.parts,
        trees,
        shore,
        waters,
        soon,
        most: coarse ? 12 : 18,
      },
      world,
      far,
    );
  await pause();
  note("world");
  const boats = new FleetView({
      baja,
      made,
      cloth,
      wakes,
      foam,
      spray,
      crowd,
      copies,
      fleet,
      wind,
    }),
    anchored = new Anchored(fleet, copies, crowd, spray);
  shore.addFlag(CELL.usa, boats.nodes.get("mail")!, [0, 5.72, 12.5], 1.7);
  shore.addFlag(CELL.usa, boats.nodes.get("woodie")!, [0, 1.75, 3.6], 0.7);
  shore.addFlag(CELL.usa, boats.nodes.get("cove-1")!, [1.1, 3.1, 3.4], 0.8);
  shore.addFlag(CELL.usa, boats.nodes.get("lone-1")!, [1.1, 3.1, 3.4], 0.8);
  shore.addMarks(fleet.courses.flatMap((c) => [c.lee, c.windward]));
  new MailJumper(
    mail,
    fleet.stops,
    boats.nodes.get("mail")!,
    crowd,
    copies,
    mulberry(8),
  );
  await pause();
  note("boats");

  // ---- The view
  const finder = new Finder(subjects(fleet, shore), shore),
    director = new Director(
      fleet.baja,
      sights(fleet),
      (x, z, soon) =>
        Math.max(blocks.top(x, z), fleet.over(x, z, soon), shore.over(x, z)),
      (x, z) => waters.room(x, z),
      (x, z, turn) => waters.reach(x, z, turn),
      opening,
      seed,
    ),
    { camera } = director;
  const view = new View(),
    mirror = new Mirror(),
    sun = new Sunlight(),
    glare = new Glare(),
    v = new Vector3();
  /** Open water a little way ahead of the camera. */
  const ahead = (random: () => number) => {
    const { ahead: way, position: at } = camera,
      far = 26 + random() * 50,
      across = (random() - 0.5) * far * 0.8,
      l = Math.hypot(way.x, way.z) || 1,
      x = at.x + (way.x * far - way.z * across) / l,
      z = at.z + (way.z * far + way.x * across) / l;
    return blocks.shore(x, z) > 5 &&
      waters.room(x, z) > -44 &&
      Math.hypot(x - fleet.baja.x, z - fleet.baja.z) > 9
      ? ([x, z] as const)
      : null;
  };
  const gulls = new Gulls(
      copies,
      mail,
      () => shore.perches(),
      (x, z) => blocks.shore(x, z),
    ),
    fish = new Fish(copies, spray, ahead);
  note("boats and people");
  await pause();

  const pace = new Pace(),
    beat = new Beat(),
    budget = new FrameBudget(gl);
  let ladder: Rung[] = [];
  let width = 1,
    height = 1,
    /** How much of the height lies behind the browser's own bar, at the bottom. */
    covered = 0,
    /** How many dots of the screen there are per CSS pixel, or fewer where they are too fine to see, and how many of the picture. */
    dots = 1,
    ratio = 1,
    level = 0,
    stay = 1,
    held: number | null = null,
    t = 40,
    frame = 0,
    glowed = 0;
  let playing = o.playing ?? true,
    visible = true,
    awake = !document.hidden,
    raf: number | null = null,
    last = 0,
    dirty = true;
  let gathered = 0,
    hover: Subject | null = null,
    visit: Subject | null = null,
    /** The one whose name is up. */
    told: Subject | null = null,
    touched = 0,
    moved = 0,
    named = 0;
  const pointer = { x: 0, y: 0, inside: false, px: 0, py: 0 };
  /** How many pixels high the picture is, and the one of what the lake mirrors. The painter makes room for them only when it paints, which is later. */
  const pixels = { picture: 1, mirror: 1 };

  const size = (faster = false) => {
    width = Math.max(1, o.room.clientWidth);
    height = Math.max(1, o.room.clientHeight);
    covered =
      parseFloat(getComputedStyle(o.room).getPropertyValue("--under")) || 0;
    dots = Math.min(
      devicePixelRatio || 1,
      coarse ? DOTS.phone : DOTS.computer,
      Math.sqrt(8.4e6 / (width * height)),
    );
    const previous = ladder.length;
    ladder = rungs(
      dots > 1.3 ? dots * FINE : dots,
      coarse ? 1 : 0,
      LEVELS.length,
      turnsFor60(screen.turn),
    );
    // If already struggling at 60, keep the same detail when faster offers arrive.
    if (faster && pace.step) pace.step += Math.max(0, ladder.length - previous);
    applySize();
  };
  const applySize = () => {
    budget.reset();
    const oldStay = stay;
    [ratio, level, stay] =
      ladder[(pace.step = Math.min(pace.step, ladder.length - 1))];
    if (held !== null) [ratio, level] = [ladder[0][0], held];
    if (stay !== oldStay) beat.reset();
    pace.aim(stay * screen.turn, stay < turnsFor60(screen.turn));
    const [wide, high] = [width, height].map((length) =>
        Math.max(1, Math.floor(length * ratio)),
      ),
      { mirror: share } = LEVELS[level];
    pixels.picture = high;
    pixels.mirror = Math.round(Math.min(700, high * share));
    director.resize(width, height);
    dirty = true;
    painter.resize(
      [wide, high],
      [Math.round(Math.min(1100, wide * share)), pixels.mirror],
      ratio < dots * 0.95 ? SHARPEN : 0,
    );
  };
  /** Height in pixels of something one metre tall, one metre away. */
  const scale = () => (height * camera.lens) / 2;

  // The picture of shadows covers what is around the boat.
  let reach = 0;
  const aimSun = () => {
    const want = director.distance * 1.15 + 26,
      n = SHADOWS.findIndex((s) => s >= want),
      next = SHADOWS[n < 0 ? SHADOWS.length - 1 : n];
    if (
      next > reach ||
      (next < reach * 0.99 && SHADOWS[SHADOWS.indexOf(reach) - 1] > want * 1.12)
    )
      reach = next;
    v.copy(director.focus).lerp(camera.position, 0.25);
    sun.look(v.x, 0, v.z, reach, coarse ? 1024 : 2048);
  };

  /** Whether a boat is in the picture and moves so much there that every step shows. One at anchor only rocks, and its mast the most. */
  const keen = (c: Craft) => {
    const { x, z } = c,
      { position: at, lens } = camera,
      high = TALL[c.kind] ?? 3;
    return (
      view.sees(x, high / 2, z, high) &&
      (pixels.picture * lens * (c.speed + 0.04 * high)) / 2 >
        9 * Math.hypot(x - at.x, at.y, z - at.z)
    );
  };
  /** Move the world on by dt seconds, and the camera with it. */
  const advance = (dt: number) => {
    t += dt;
    wind.update(dt);
    fleet.step(t, dt, (x, z) => wind.at(x, z), keen);
    boats.trail(t, dt, camera.position);
    fish.update(dt);
  };
  const see = () => {
    view.set(
      camera.clip.elements,
      camera.position.x,
      camera.position.y,
      camera.position.z,
    );
  };
  /** Set for a picture from anywhere, until the film plays on. */
  let fixed: (() => void) | null = null;
  const look = (dt: number, still = false) => {
    if (fixed) fixed();
    else director.update(t, dt, still);
    see();
  };
  /** Put every boat, flag and float where it is now. */
  const settle = (dt: number) => {
    boats.update(t, dt, camera.position, view);
    anchored.update(t);
    shore.update(t, camera.position, view);
  };
  const side = [0, 0, 0],
    up = [0, 0, 0],
    way = [0, 0, 0],
    moment: Moment = {
      time: 0,
      passed: 0,
      view,
      ahead: way,
      side,
      up,
      aspect: 1,
      lens: 1,
      mirrored: null,
      reflect: true,
      follow: mirror.follow,
      sun: sun.view,
      edge: 0,
      shadows: true,
      glow: true,
      glare: glare.now,
      gusts: wind.now,
      ways: wind.ways,
      reach: 1,
    };
  /** Draws the film as it is after `dt` more seconds of it. `passed` seconds went by on the clock. */
  const draw = (dt: number, passed = 1 / 60) => {
    const l = LEVELS[level],
      aim =
        pointer.inside && playing && last - moved < POINTING * 1000
          ? pointer
          : null,
      { aspect, lens, position: at } = camera;
    frame++;
    crowd.update(t, dt, camera, view, scale(), aim, height);
    gulls.update(t, dt, camera, aim, height);
    cloth.update();
    spray.send(t);
    wakes.send();
    foam.send();
    trees.sort(
      camera,
      view,
      director.focus,
      l.trees,
      dt || 1,
      dirty,
      director.standing,
    );
    glare.update(
      camera,
      at.y - blocks.shadeTop(at.x, at.z),
      -blocks.shore(at.x, at.z),
      dt || 1,
    );
    // What only changes slowly takes turns, so no picture has to wait for all of it.
    const interval = turnsFor60(pace.goal),
      mirrored = l.mirror ? mirror.look(camera) : null,
      reflect =
        !!mirrored &&
        mirror.renew(
          camera,
          visit?.craft ?? fleet.baja,
          fleet.all,
          dt,
          (pixels.mirror * lens) / 2,
          2 * interval,
          dirty,
        ),
      // At 120 Hz the camera and waves still move every frame. Refresh shadows
      // at 60, or 30 when a metre at the boat covers fewer than three CSS pixels.
      distant = scale() < 3 * director.distance && pace.goal < 18,
      shadows =
        dirty || frame % (interval * Math.max(l.shadow, distant ? 2 : 1)) === 0,
      glow = dirty || frame - glowed >= 2 * interval + (reflect ? 1 : 0);
    // Keep the light's projection paired with the shadow map it produced.
    if (shadows) aimSun();
    if (glow) glowed = frame;
    copies.send([
      {
        on: ON.screen,
        view,
        scale: (pixels.picture * lens) / 2,
        most: DETAIL.near,
      },
      ...(reflect
        ? [
            {
              on: ON.mirror,
              view: mirrored!,
              scale: (pixels.mirror * lens) / 2,
              most: DETAIL.usual,
            },
          ]
        : []),
      ...(shadows
        ? [
            {
              on: ON.shadow,
              view: sun.view,
              scale: (coarse ? 512 : 1024) / reach,
              flat: true,
              most: DETAIL.usual,
            },
          ]
        : []),
    ]);
    camera.ahead.toArray(way);
    v.copy(camera.right)
      .multiplyScalar(aspect / lens)
      .toArray(side);
    v.copy(camera.up).divideScalar(lens).toArray(up);
    painter.paint(
      Object.assign(moment, {
        time: t,
        passed,
        aspect,
        lens,
        mirrored,
        reflect,
        edge: sun.edge,
        shadows,
        glow,
        reach: l.trees.reach,
      }),
    );
    dirty = false;
    const sky =
      covered && o.onSky && frame % interval === 0
        ? edge.look(8 * ratio)
        : null;
    if (sky) o.onSky!(`rgb(${sky})`);
  };

  // ---- Names
  const tell = (s: Subject | null) => {
    if (s === told) return;
    told = s;
    measure = 15;
    o.onSpot?.(s && { id: s.id, name: s.name, fact: s.fact });
    canvas.style.cursor = hover ? "pointer" : "";
  };
  let measure = 0,
    wide = 240,
    tallLabel = 70;
  const placeLabel = () => {
    const s = told;
    if (!s) return;
    // React fills in the new words a moment later, so keep measuring for a few frames.
    if (measure > 0) {
      measure--;
      const box = o.label.firstElementChild as HTMLElement | null;
      if (box) {
        wide = box.offsetWidth;
        tallLabel = box.offsetHeight;
      }
    }
    const at = s.where();
    v.set(at.x, at.y, at.z);
    const d = v.distanceTo(camera.position);
    camera.see(v);
    const x = Math.min(width - 12, Math.max(12, (v.x * 0.5 + 0.5) * width)),
      y =
        (0.5 - v.y * 0.5) * height -
        Math.min(height * 0.3, (s.size * scale()) / d) -
        10;
    o.label.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(tallLabel + 10, Math.min(height - covered - 40, y)).toFixed(1)}px)`;
    o.label.style.setProperty(
      "--shift",
      `${(Math.min(0, width - 12 - x - wide / 2) || Math.max(0, 12 + wide / 2 - x)).toFixed(1)}px`,
    );
    o.label.dataset.off = String(
      v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.2,
    );
  };
  const greet = (s: Subject, k: number) => {
    const c = s.craft;
    if (c) {
      c.cheer = Math.max(c.cheer, k);
      if ("boat" in c) {
        const b = c.boat as { cheer: number };
        b.cheer = Math.max(b.cheer, k * 0.8);
      }
    } else
      for (const r of fleet.rafted)
        if (r.party.party.id === s.id) r.cheer = Math.max(r.cheer, k);
  };
  const go = (s: Subject) => {
    greet(s, 1);
    s.choose?.();
    if (s.id === "baja") {
      home();
      return;
    }
    visit = s;
    o.onFollow?.(s.id);
    director.visit(s, t);
    if (!playing) director.cut(t);
    named = performance.now();
    wake();
  };
  const home = () => {
    visit = null;
    o.onFollow?.("baja");
    director.home(t, !playing);
    if (!playing) director.cut(t);
    wake();
  };

  // ---- Pointer, touch, wheel and keys
  const spotAt = (e: { clientX: number; clientY: number }) => {
    const b = canvas.getBoundingClientRect(),
      scale = width / b.width;
    return { x: (e.clientX - b.left) * scale, y: (e.clientY - b.top) * scale };
  }; // it is a little larger during the first seconds
  const touches = new Map<number, { x: number; y: number }>();
  let grabbed: { x: number; y: number; dragging: boolean } | null = null,
    spread = 0,
    blown = 0;
  const lastWater = new Vector3(1e9, 0, 0);
  const point = (x: number, y: number, touch: boolean) => {
    pointer.px = x;
    pointer.py = y;
    pointer.x = (x / width) * 2 - 1;
    pointer.y = 1 - (y / height) * 2;
    pointer.inside = true;
    moved = performance.now();
    if (!touch) director.point(pointer.x, pointer.y);
    const p = director.water(pointer.x, pointer.y);
    if (!p) {
      lastWater.x = 1e9;
      return;
    }
    const dx = p.x - lastWater.x,
      dz = p.z - lastWater.z,
      far = Math.hypot(dx, dz),
      radius = Math.min(75, Math.max(5, p.distanceTo(camera.position) * 0.085)),
      now = performance.now();
    if (far > 1e6) {
      lastWater.copy(p);
      return;
    }
    if (playing && far > radius * 0.42 && now - blown > 90) {
      wind.blow(
        p.x,
        p.z,
        dx,
        dz,
        radius,
        0.45 + Math.min(0.75, (far / radius) * 0.3),
      );
      blown = now;
      lastWater.copy(p);
    }
  };
  const on = <K extends keyof HTMLElementEventMap>(
    name: K,
    f: (e: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ) => {
    canvas.addEventListener(name, f, options);
    undo.push(() => canvas.removeEventListener(name, f, options));
  };
  on("pointerdown", (e) => {
    if (e.button > 0) return;
    const p = spotAt(e);
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, p);
    director.catch();
    grabbed = { ...p, dragging: touches.size > 1 };
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      spread = Math.hypot(a.x - b.x, a.y - b.y);
      director.hold(true);
    }
    point(p.x, p.y, e.pointerType !== "mouse");
    wake();
  });
  on("pointermove", (e) => {
    const p = spotAt(e),
      before = touches.get(e.pointerId);
    if (before && grabbed) {
      touches.set(e.pointerId, p);
      if (touches.size >= 2) {
        const [a, b] = [...touches.values()],
          now = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread > 0 && now > 0) director.zoom(spread / now);
        spread = now;
      } else {
        // Count the whole stroke once it is clearly a drag, even with many tiny touch events.
        const from = grabbed.dragging ? before : grabbed,
          dx = p.x - from.x,
          dy = p.y - from.y;
        if (
          !grabbed.dragging &&
          Math.hypot(dx, dy) > (e.pointerType === "mouse" ? 4 : 6)
        ) {
          grabbed.dragging = true;
          director.hold(true);
          canvas.style.cursor = "grabbing";
        }
        if (grabbed.dragging) director.drag(dx, dy, height);
      }
    }
    if (touches.size < 2) point(p.x, p.y, e.pointerType !== "mouse");
    wake();
  });
  /** A click on open water makes a fish jump there, bigger when it is far away. */
  const poke = () => {
    const p = playing ? director.water(pointer.x, pointer.y) : null;
    if (!p || blocks.shore(p.x, p.z) < 3) return;
    fish.jump(
      p.x,
      p.z,
      Math.min(5, Math.max(1, p.distanceTo(camera.position) / 42)),
    );
    wind.blow(
      p.x,
      p.z,
      0,
      -1,
      Math.max(4, p.distanceTo(camera.position) * 0.04),
      0.7,
    );
  };
  const release = (e: PointerEvent) => {
    const tapped =
      grabbed &&
      !grabbed.dragging &&
      touches.size === 1 &&
      e.type === "pointerup";
    touches.delete(e.pointerId);
    spread = 0;
    if (tapped) {
      const s = finder.find(
        pointer.px,
        pointer.py,
        camera,
        width,
        height,
        e.pointerType === "mouse" ? 24 : 38,
        hover,
      );
      if (s) go(s);
      else poke();
    }
    if (!touches.size) {
      director.hold(false);
      grabbed = null;
      canvas.style.cursor = "";
      if (e.pointerType !== "mouse") pointer.inside = false;
    }
    wake();
  };
  on("pointerup", release);
  on("pointercancel", release);
  on("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !touches.size) {
      pointer.inside = false;
      hover = null;
      director.point(0, 0);
      lastWater.x = 1e9;
      wake();
    }
  });
  on(
    "wheel",
    (e) => {
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
      director.zoom(
        Math.exp(
          Math.max(
            -0.5,
            Math.min(0.5, e.deltaY * lines * (e.ctrlKey ? 0.009 : 0.0016)),
          ),
        ),
      );
      wake();
    },
    { passive: false },
  );
  on("keydown", (e) => {
    const step = height * 0.14,
      moves: Record<string, () => void> = {
        ArrowLeft: () => director.drag(step, 0, height),
        ArrowRight: () => director.drag(-step, 0, height),
        ArrowUp: () => director.drag(0, step * 0.5, height),
        ArrowDown: () => director.drag(0, -step * 0.5, height),
        "+": () => director.zoom(0.75),
        "=": () => director.zoom(0.75),
        "-": () => director.zoom(1.34),
        _: () => director.zoom(1.34),
        Escape: home,
        "0": home,
        Home: home,
        " ": () => play(!playing),
      };
    const f = moves[e.key];
    if (!f || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    f();
    wake();
  });

  // ---- The loop: runs while in view; a still picture is redrawn only when something changes.
  let settling = 0,
    /** Once the first picture is there. */
    running = false;
  /** From 0 to 1 in the first moments, while the still gives way to this picture: the world starts to move from standing, so the two never differ. */
  let begun = 0;
  /** Until the camera leaves the place where the film begins. */
  let above = true;
  const tick = (now: number) => {
    // Keep ownership of this frame through the chores. A chore can queue another
    // chore and call nudge(), which must not start a second animation loop.
    if (screen.offer(now)) {
      beat.reset();
      size(true);
    }
    const ms = last ? now - last : stay * screen.turn;
    if (ms <= 0 || (last && stay > 1 && ms < (stay - 0.5) * screen.turn)) {
      raf = requestAnimationFrame(tick);
      return;
    }
    budget.begin();
    last = now;
    const dt = Math.min(0.05, beat.step(ms, screen.turn) / 1000);
    settling -= dt;
    if (playing) begun = Math.min(1, begun + dt / 0.8);
    const passed = playing ? dt * begun * begun : 0;
    if (visit && !touches.size && playing && now - touched > PATIENCE * 1000)
      home();
    if (playing) advance(passed);
    look(dt);
    if (above && !director.opening) {
      above = false;
      o.onDive?.();
    }
    settle(passed);
    // Things drift past a resting pointer; that isn't pointing.
    if (pointer.inside && !touches.size && now - moved < POINTING * 1000) {
      const s = finder.find(
        pointer.px,
        pointer.py,
        camera,
        width,
        height,
        20,
        hover,
      );
      if (s !== hover) {
        hover = s;
        if (s) greet(s, 0.35);
      }
      canvas.style.cursor = hover ? "pointer" : "";
    } else if (!touches.size) {
      hover = null;
      canvas.style.cursor = "";
    }
    if (visit && !director.arrived(t)) named = now;
    tell(hover ?? (now - named < NAMED * 1000 ? visit : null));
    draw(passed, dt);
    // In the middle of a flight across the lake.
    if (director.leap(t)) dissolve(canvas);
    placeLabel();
    const { baja } = fleet;
    blocks.update(
      dt,
      director.focus,
      visit
        ? visit.where()
        : {
            x: baja.x + baja.fx * baja.speed * SOON,
            z: baja.z + baja.fz * baja.speed * SOON,
          },
    );
    if (!playing && blocks.fading) settling = 1.5;
    // Boats and gulls that were left behind turn up again somewhere near, but not while the camera may still be turning away from them.
    if (t > gathered + 1 && director.arrived(t) && !director.choosing) {
      gathered = t;
      soon(() =>
        fleet.gather(
          director.focus,
          (x, z, wide) =>
            view.sees(x, 5, z, wide) || director.holds(x, z, wide),
        ),
      );
      soon(() =>
        gulls.gather(director.focus, (x, z) => view.sees(x, 10, z, 40)),
      );
    }
    // At least one, and more of the small ones.
    const started = performance.now();
    do chores.shift()?.();
    while (chores.length && performance.now() - started < 0.8);
    inspect.watch?.(now, dt, ms);
    if (
      playing &&
      held === null &&
      pace.next(ms, ladder.length - 1, budget.fits)
    )
      applySize();
    if (playing || settling > 0 || chores.length)
      raf = requestAnimationFrame(tick);
    else rest();
  };
  /** Keeps a film that stands still going for a moment. */
  function nudge() {
    settling = 1.5;
    if (running && raf === null && visible && awake) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  }
  const wake = () => {
    touched = performance.now();
    nudge();
  };
  const rest = () => {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    last = 0;
    pace.fresh();
    budget.reset();
    beat.reset();
  };
  const play = (now: boolean) => {
    if (now) fixed = null;
    if (playing !== now) {
      playing = now;
      o.onPlaying?.(now);
    }
    wake();
  };

  const seen = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) wake();
        else rest();
      },
      { rootMargin: "60px" },
    ),
    sized = new ResizeObserver(() => {
      size();
      wake();
    });
  const hidden = () => {
    awake = !document.hidden;
    if (awake) wake();
    else rest();
  };
  document.addEventListener("visibilitychange", hidden);
  undo.push(
    () => {
      running = false;
      rest();
    },
    () => seen.disconnect(),
    () => sized.disconnect(),
    () => document.removeEventListener("visibilitychange", hidden),
  );

  const inspect: Inspect = {
    painter,
    director,
    fleet,
    crowd,
    seed,
    things: finder.all,
    watch: null,
    stats: () => ({
      calls: painter.calls,
      triangles: painter.triangles,
      trees: trees.shown,
      people: crowd.shown,
      everyone: crowd.people.length,
      blocks: blocks.here,
      busy: blocks.busy,
      average: pace.average,
      goal: pace.goal,
      step: pace.step,
      steps: ladder.length,
      ratio,
      level,
      levels: LEVELS.length,
      wide: painter.picture.width,
      high: painter.picture.height,
      turn: screen.turn,
      stay,
      t,
    }),
    step(seconds) {
      for (let s = 0; s < seconds; s += 1 / 30) {
        advance(1 / 30);
        look(1 / 30);
        settle(1 / 30);
        crowd.update(t, 1 / 30, camera, view, 1);
      }
      dirty = true;
      draw(0);
    },
    from(eye, to, fov = 38) {
      playing = false;
      fixed = null;
      look(0, true);
      fixed = () => {
        camera.position.set(...eye);
        camera.lookAt(...to);
        camera.fov = fov;
        camera.near = 0.3;
        camera.update();
        director.focus.set(...to);
        director.distance = camera.position.distanceTo(director.focus);
      };
      look(0);
      settle(0);
      dirty = true;
      draw(0);
      rest();
    },
    hold(l) {
      held = l;
      applySize();
    },
  };

  // ---- First picture
  /** Every block close by goes to the card as soon as it is here, but always in the same order. */
  const close = (async () => {
    for (const n of world.near) {
      const block = await o.parts.first("block", n);
      signal?.throwIfAborted();
      blocks.begin(block);
    }
  })();
  close.catch(() => {});
  t = -HEAD_START.reduce((sum, dt) => sum + dt);
  for (let i = 0; i < HEAD_START.length; i++) {
    advance(HEAD_START[i]);
    if (i % 20 === 19) await pause();
  }
  t = 0;
  note("eight seconds");
  await close;
  note("shore");
  {
    const [x, z] = opening.toward;
    blocks.look(x, z);
    gulls.gather({ x, z }, () => false);
    cloth.seal();
  }
  // This moment is what the still picture shows. From here on every visit goes its own way.
  size();
  fleet.depart(seed);
  look(0, true);
  settle(0);
  note("head start");
  o.onBuilt?.();
  await Promise.all([parts.clouds, ready]);
  signal?.throwIfAborted();
  note("go");
  painter.paintForest(crowns, leaves);
  cancelAnimationFrame(count);
  o.room.append(canvas);
  draw(0);
  note("first picture");
  o.onPlaying?.(playing);
  o.onReady?.(
    finder.all.flatMap(({ id, button }) => (button ? [{ id, button }] : [])),
  );
  await Promise.race([
    new Promise(requestAnimationFrame),
    new Promise((done) => setTimeout(done, 100)),
  ]);
  await pause(); // it is on its way to the screen
  note("ready");
  running = true;
  // The other shaders. Without them there are no wakes, no shadows near the boat, no glass, no spray and no glow.
  (async () => {
    for (const [name, recipe] of lateRecipes(o.shaders)) {
      o.kindled.add(recipe);
      const [program] = await o.kindled.ready();
      signal?.throwIfAborted();
      const begin = () => soon(() => painter.begin(name, program));
      // Without the maps of the shore there would be no water for the wind.
      if (name === "surface") void blocks.known.then(begin);
      else begin();
    }
    note("all shaders");
    o.kindled.snuff(false);
  })().catch(() => {});
  (async () => {
    // The whole lake, then the sharp photo of it and all of the sky.
    await use(
      "land",
      (all) => {
        blocks.grow(all);
        fleet.learn(all.round);
      },
      o.parts.later("land", 1),
    );
    void use("far", (all) => blocks.cover(all), o.parts.later("far", 1));
    void use(
      "clouds",
      (all) => soon(() => painter.setClouds(all, clouds)),
      o.parts.later("clouds", 1),
    );
    // Until their details are here, all boats and people look as they do from afar.
    void use(
      "details",
      ({ models, people }) => {
        for (const [detail, figure] of people)
          soon(() => crowd.fill(detail, figure));
        for (const [name, all] of Object.entries(models))
          soon(() =>
            all.forEach(
              (model, detail) => model && copies.fill(name, detail, model),
            ),
          );
      },
      o.parts.later("details"),
    ).catch(() => {});
    await use(
      "baja",
      ({ body, glass, propeller, wheel }) => {
        soon(() => painter.keep(body));
        soon(() => painter.keep(glass, propeller, wheel));
        soon(() => {
          copies.fill("baja-propeller", DETAIL.usual, { body: propeller });
          copies.fill("baja-wheel", DETAIL.usual, { body: wheel });
          copies.fill("baja", DETAIL.near, { body, glass });
        });
      },
      o.parts.later("baja"),
    );
  })().catch(() => {});
  sized.observe(o.room);
  seen.observe(canvas);
  wake();

  return {
    visit(id) {
      const s = finder.all.find((x) => x.id === id);
      if (s) go(s);
    },
    home,
    play,
    wait(on) {
      director.waits = on;
    },
    dispose: stop,
    zoom(factor) {
      director.zoom(factor);
      wake();
    },
    inspect,
  };
}

/** Lays a copy of the picture over it that fades away, while the next picture already shows another place. */
function dissolve(canvas: HTMLCanvasElement) {
  const copy = document.createElement("canvas"),
    { width, height } = canvas;
  // Nobody sees how sharp something is that is leaving.
  copy.width = Math.ceil(width / 2);
  copy.height = Math.ceil(height / 2);
  copy.getContext("2d")?.drawImage(canvas, 0, 0, copy.width, copy.height);
  canvas.after(copy);
  copy.animate(
    { opacity: [1, 0] },
    { duration: 900, easing: "ease-in-out" },
  ).onfinish = () => copy.remove();
}

// A running scene can't swap its parts, so while developing, a change to any scene file reloads the page.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
