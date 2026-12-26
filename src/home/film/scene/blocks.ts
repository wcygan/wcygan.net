/**
 * The shore around the boat, up close. The painter always has a plain version of the whole lake, and this brings what stands on the nearest blocks:
 * it fetches a block when the boat comes near, puts one part of it on the graphics card after each picture, and then lets it take the place of the plain one.
 * It also answers how high things are and how far the shore is.
 */
import { ON } from "../draw/codes";
import type { Painter, Pixels, Solid } from "../draw/painter";
import type { Loading } from "../load/index";
import { ACROSS, BLOCK, DOWN, awayFrom, blockAt, cornerOf } from "../pack/lake";
import { DOTS, shadeHeight, type Block } from "./block";
import { HeightMap } from "./heights";
import { metresOf } from "./outline";
import type { Waters } from "./places";
import type { Shore } from "./shore";
import type { Trees } from "./trees";
import { WORLD, type World } from "./world";

interface Place {
  x: number;
  z: number;
}
/** A house: its middle, the cosine and sine of its yaw, half its length and width, and the height of its top. */
type Roof = readonly [
  x: number,
  z: number,
  cos: number,
  sin: number,
  long: number,
  wide: number,
  top: number,
];
/** A block that is there up close, or on its way in or out. */
interface Close {
  n: number;
  heights: HeightMap;
  shade: Uint8Array;
  roofs: Roof[];
  solids: Solid[];
  /** Everything of it is on the graphics card. */ ready: boolean;
  leaving: boolean;
  /** How much shows of its trees, and of the plain ones that stand in for them. */
  fine: number;
  plain: number;
  arrive: () => void;
}

/** Metres from the boat to a block's nearest side within which it is fetched, and beyond which it goes again. */
const COMES = 700,
  GOES = 1050,
  /** Seconds that trees take to come up. */
  FADE = 0.6,
  /** Seconds between looking for blocks that are missing, and before one that failed is asked for again. */
  LOOKS = 0.4,
  AGAIN = 8,
  /** So many are fetched at the same time. */
  AT_ONCE = 3,
  /** Houses are looked for in squares this many metres wide. */
  CELL = 48,
  /** The camera stays this clear of houses. */
  CLEAR = 3;
/** The maps of the shore cover this many blocks to each side of the one with the boat, and count up to so many metres from it. */
const SIDE = 2,
  HALF = SIDE * BLOCK,
  EMPTY = new Uint8Array(DOTS * DOTS);

const dot = (v: number) => Math.min(DOTS - 1, Math.max(0, (v / 2) | 0));

export class Blocks {
  world: World;
  /** Settles once the maps know how far the shore is all around. */
  readonly known: Promise<void>;
  private knows!: () => void;
  private wide: HeightMap;
  private readonly fine: Set<number>;
  private readonly close = new Map<number, Close>();
  private readonly coming = new Set<number>();
  private readonly failed = new Map<number, number>();
  private readonly roofs = new Map<number, Roof[]>();
  private land: { ground: Solid; built: Solid; photo: WebGLTexture };
  private since = LOOKS;
  private clock = 0;
  /** The distances to the shore in each block of the map. */
  private readonly near = new Map<number, Uint8Array>();
  /** Which block's shade is on the map, by its place there, and whether it is more than nothing. */
  private readonly shaded = new Map<number, { n: number; full: boolean }>();
  /** The blocks whose distances or shade are on their way to the maps. */
  private readonly asked = new Set<number>();
  private readonly shading = new Set<number>();
  /** The block in the middle of the maps, or -1 when something about them has changed. */
  private middle = -1;
  /** Whether the maps lack something close by, and how strongly they show. */
  private open = false;
  private strength = 1;
  private settled = false;
  /** How many blocks close by are not there yet. */
  private wants = 0;

  constructor(
    private readonly d: {
      painter: Painter;
      parts: Pick<Loading, "later">;
      trees: Trees;
      shore: Shore;
      waters: Waters;
      /** Does something after the next picture, or after one of those that follow. */
      soon: (chore: () => void) => void;
      /** So many blocks may be there at once. */ most: number;
    },
    world: World,
    photo: Pixels,
  ) {
    this.world = world;
    this.wide = new HeightMap(world.heights);
    this.fine = new Set(world.near);
    this.known = new Promise((done) => {
      this.knows = () => {
        this.settled = true;
        done();
      };
    });
    this.land = this.lay(world, d.painter.photo(photo));
    d.painter.add(world.observatory, ON.screen | ON.mirror);
    d.painter.setWoods(world.woods);
  }

  // ---- The whole lake

  private lay({ ground, built }: World, photo: WebGLTexture) {
    const { painter } = this.d,
      [x, z] = cornerOf(0),
      on = ON.screen | ON.mirror;
    return {
      photo,
      built: painter.add(built, on, { once: true, starts: built.starts }),
      ground: painter.add(ground, on, {
        once: true,
        starts: ground.starts,
        oneSided: true,
        picture: photo,
        box: [x, z, ACROSS * BLOCK, DOWN * BLOCK],
      }),
    };
  }
  /** Takes in all of the lake, one part after each picture. */
  grow(world: World) {
    const { painter, soon, waters } = this.d,
      before = this.land;
    this.wide = new HeightMap(world.heights);
    waters.chart = world.room;
    for (const n of world.near) this.fine.add(n);
    this.world = world;
    this.middle = -1;
    painter.setShore(WORLD.columns, world.shore!);
    soon(() => painter.setWoods(world.woods));
    soon(() => {
      this.land = this.lay(world, before.photo);
      before.ground.picture = undefined;
      painter.remove(before.ground);
      painter.remove(before.built);
    });
  }
  /** Exchanges the photo of all of it. */
  cover(photo: Pixels) {
    const { painter, soon } = this.d;
    soon(() => {
      const before = this.land.photo;
      this.land.photo = this.land.ground.picture = painter.photo(photo);
      painter.gl.deleteTexture(before);
    });
  }

  // ---- Coming and going

  /** The steps that put a block on the graphics card. */
  private *bring(b: Block, c: Close) {
    const { painter, trees } = this.d,
      { n } = b,
      [x, z] = cornerOf(n);
    c.solids.push(
      painter.add(b.ground, 0, {
        once: true,
        block: n,
        oneSided: true,
        picture: painter.photo(b.photo),
        box: [x, z, BLOCK, BLOCK],
      }),
    );
    yield;
    if (b.built.index.length)
      c.solids.push(
        painter.add(b.built, 0, { once: true, block: n, ends: b.ends }),
      );
    yield;
    trees.add(n, b.trees, c.fine);
  }
  private enter(b: Block): Close {
    const c: Close = {
      n: b.n,
      heights: new HeightMap(b.heights),
      shade: b.shade,
      roofs: [],
      solids: [],
      ready: false,
      leaving: false,
      fine: 0,
      plain: 1,
      arrive: () => this.d.shore.arrive(b, c.heights),
    };
    for (let i = 0; i < b.roofs.length; i += 7)
      c.roofs.push([...b.roofs.subarray(i, i + 7)] as unknown as Roof);
    this.close.set(b.n, c);
    this.middle = -1;
    for (const [key, roof] of this.cells(c))
      (this.roofs.get(key) ?? this.roofs.set(key, []).get(key)!).push(roof);
    return c;
  }
  /** Every square that each house of a block reaches into. */
  private *cells({ roofs }: Close) {
    for (const roof of roofs) {
      const [x, z, , , l, w] = roof,
        far = Math.hypot(l, w) + CLEAR;
      for (
        let i = Math.floor((x - far) / CELL);
        i <= Math.floor((x + far) / CELL);
        i++
      )
        for (
          let j = Math.floor((z - far) / CELL);
          j <= Math.floor((z + far) / CELL);
          j++
        )
          yield [i * 4096 + j, roof] as const;
    }
  }
  /** Puts a block there at once, for the first picture. */
  begin(b: Block) {
    const c = this.enter(b);
    c.fine = 1;
    c.plain = 0;
    for (const _ of this.bring(b, c));
    c.ready = true;
    this.d.painter.groves[b.n] = 0;
    this.change(c, true);
  }
  /** Fills the maps with what is there now, for a camera that looks at this place. */
  look(x: number, z: number) {
    for (const n of this.around(x, z)) this.shadow(n);
    this.d.painter.look(x, z, HALF, 1);
  }
  /** Lets the block take the place of its plain version, or give it back. */
  private change({ n, solids, arrive }: Close, here: boolean) {
    const { painter, shore } = this.d;
    painter.close[n] = +here;
    solids.forEach((s, i) => {
      s.on = here ? (i ? ON.all : ON.screen | ON.mirror) : 0;
    });
    if (here) arrive();
    else shore.leave(n);
  }

  private async fetch(n: number) {
    const { parts, soon } = this.d;
    this.coming.add(n);
    try {
      const b = await parts.later("block", n),
        c = this.enter(b),
        steps = this.bring(b, c),
        next = () => {
          if (steps.next().done) c.ready = true;
          else soon(next);
        };
      soon(next);
    } catch {
      this.failed.set(n, this.clock);
    } finally {
      this.coming.delete(n);
    }
  }
  private drop(c: Close) {
    const { painter, trees } = this.d;
    this.close.delete(c.n);
    trees.remove(c.n);
    for (const s of c.solids) painter.remove(s);
    for (const [key, roof] of this.cells(c)) {
      const list = this.roofs.get(key)!.filter((r) => r !== roof);
      if (list.length) this.roofs.set(key, list);
      else this.roofs.delete(key);
    }
  }

  /** `at` is what the camera looks at, and `ahead` where it will be some seconds later. */
  update(dt: number, at: Place, ahead: Place) {
    this.clock += dt;
    this.fade(dt);
    this.aim(dt, at);
    if ((this.since += dt) < LOOKS) return;
    this.since = 0;
    const { most } = this.d,
      { fine, close, coming, failed, clock } = this,
      far = (n: number) =>
        Math.min(awayFrom(n, at.x, at.z), awayFrom(n, ahead.x, ahead.z) + 60);
    for (const c of close.values())
      if (c.ready && far(c.n) > GOES) c.leaving = true;
    const here = [...close.values()].filter((c) => !c.leaving);
    const want = [...fine]
      .filter((n) => !close.has(n) && !coming.has(n) && far(n) < COMES)
      .filter((n) => clock - (failed.get(n) ?? -AGAIN) >= AGAIN)
      .sort((a, b) => far(a) - far(b));
    let room = most - here.length - coming.size;
    for (const n of want) {
      if (coming.size >= AT_ONCE) break;
      if (room-- <= 0) {
        // The farthest one makes room, if it is much farther away.
        const last = here.reduce((a, b) => (far(b.n) > far(a.n) ? b : a));
        if (!last.ready || far(last.n) < far(n) + 150) break;
        last.leaving = true;
        here.splice(here.indexOf(last), 1);
      }
      void this.fetch(n);
    }
    this.wants = want.length;
  }
  private fade(dt: number) {
    const { painter, trees } = this.d,
      step = dt / FADE;
    for (const c of this.close.values()) {
      if (!c.ready || (!c.leaving && !c.plain)) continue;
      const here = !!painter.close[c.n];
      if (!c.leaving) {
        // First its trees come up, then everything solid changes over, and then the plain trees go.
        if (c.fine < 1) {
          c.fine = Math.min(1, c.fine + step);
          trees.show(c.n, c.fine);
          if (c.fine === 1) this.change(c, true);
        } else c.plain = Math.max(0, c.plain - step);
      } else if (c.plain < 1) c.plain = Math.min(1, c.plain + step);
      else if (here) this.change(c, false);
      else {
        c.fine = Math.max(0, c.fine - step);
        trees.show(c.n, c.fine);
        if (!c.fine) this.drop(c);
      }
      painter.groves[c.n] = c.plain;
    }
  }

  // ---- The maps of the shore around the boat

  /** The blocks that the maps should hold. */
  private around(x: number, z: number) {
    const all: number[] = [];
    for (let j = -SIDE; j <= SIDE; j++)
      for (let i = -SIDE; i <= SIDE; i++) {
        const n = blockAt(x + i * BLOCK, z + j * BLOCK);
        if (n >= 0) all.push(n);
      }
    return all;
  }
  /** Where a block is on the maps: the same place as those six farther on. */
  private slot(n: number) {
    return ((n % ACROSS) % 6) + 6 * (((n / ACROSS) | 0) % 6);
  }
  private shadow(n: number) {
    const { painter } = this.d,
      slot = this.slot(n),
      held = this.shaded.get(slot),
      shade = this.close.get(n)?.shade;
    if (held?.n === n && (held.full || !shade)) return;
    this.shaded.set(slot, { n, full: !!shade });
    painter.map("uShade", n, shade ?? EMPTY);
  }
  private aim(dt: number, { x, z }: Place) {
    const n = blockAt(x, z);
    if (n !== this.middle) {
      this.middle = n;
      this.gather(x, z);
    }
    this.strength = this.open ? 0 : Math.min(1, this.strength + dt / FADE);
    this.d.painter.look(x, z, HALF, this.strength);
  }
  /** Asks for whatever the maps lack around a place. */
  private gather(x: number, z: number) {
    const { painter, parts, soon } = this.d,
      { near, asked, shaded, shading, world } = this;
    let missing = !world.shore;
    this.open = false;
    for (const n of this.around(x, z)) {
      const held = shaded.get(this.slot(n)),
        beside = awayFrom(n, x, z) < BLOCK;
      if (held?.n !== n || (!held.full && this.close.has(n))) {
        if (held?.n !== n && beside) this.open = true;
        if (!shading.has(n)) {
          shading.add(n);
          soon(() => {
            shading.delete(n);
            this.middle = -1;
            this.shadow(n);
          });
        }
      }
      if (near.has(n)) continue;
      missing = true;
      // Until they are known for the first time, nothing needs the distances.
      if (this.settled && beside) this.open = true;
      if (!world.shore || asked.has(n)) continue;
      asked.add(n);
      parts.later("shore", n).then(
        (data) =>
          soon(() => {
            // Whatever was at this place of the map before is gone.
            for (const m of near.keys())
              if (this.slot(m) === this.slot(n)) near.delete(m);
            near.set(n, data);
            asked.delete(n);
            this.middle = -1;
            painter.map("uNear", n, data);
          }),
        () => asked.delete(n),
      );
    }
    if (!missing) this.knows();
  }

  // ---- Answers

  /** Metres to the shore, less than nothing on land. */
  readonly shore = (x: number, z: number) => {
    const n = blockAt(x, z),
      near = this.near.get(n),
      { shore } = this.world;
    if (near) {
      const [x0, z0] = cornerOf(n);
      return metresOf(near[dot(z - z0) * DOTS + dot(x - x0)]);
    }
    if (!shore) return this.d.waters.room(x, z) + 30;
    const i = Math.floor((x - WORLD.x) / WORLD.cell),
      j = Math.floor((z - WORLD.z) / WORLD.cell);
    return i < 0 || j < 0 || i >= WORLD.columns || j >= WORLD.rows
      ? -99
      : metresOf(shore[j * WORLD.columns + i]);
  };
  /** The height above the lake below which the shore hides the sun. */
  readonly shadeTop = (x: number, z: number) => {
    const n = blockAt(x, z),
      shade = this.close.get(n)?.shade;
    if (!shade) return shadeHeight(0);
    const [x0, z0] = cornerOf(n);
    return shadeHeight(shade[dot(z - z0) * DOTS + dot(x - x0)]);
  };
  readonly ground = (x: number, z: number) =>
    (this.close.get(blockAt(x, z))?.heights ?? this.wide).at(x, z);
  /** Height of whatever a camera would bump into: a roof, or the ground. */
  readonly top = (x: number, z: number) => {
    let y = this.ground(x, z);
    for (const [hx, hz, c, s, l, w, top] of this.roofs.get(
      Math.floor(x / CELL) * 4096 + Math.floor(z / CELL),
    ) ?? []) {
      const dx = x - hx,
        dz = z - hz;
      if (
        Math.abs(dx * c - dz * s) < l + CLEAR &&
        Math.abs(dx * s + dz * c) < w + CLEAR
      )
        y = Math.max(y, top);
    }
    return y;
  };
  /** How many blocks are there, and how much is on its way in or out. */
  get here() {
    return this.close.size;
  }
  /** Only changes already visible need another frame while paused. Incoming data wakes the film itself. */
  get fading() {
    for (const c of this.close.values())
      if (c.ready && (c.leaving || c.plain)) return true;
    return false;
  }

  get busy() {
    return (
      this.coming.size +
      this.asked.size +
      this.shading.size +
      this.wants +
      [...this.close.values()].filter((c) => c.leaving || c.plain).length
    );
  }
}
