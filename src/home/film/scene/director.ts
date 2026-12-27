/**
 * The camera. It begins high above the north shore, dives to the Baja, goes around it once, and stays with it in one continuous take: behind it, beside it, ahead of it, high above it, all the way around it,
 * or slowing down to let it run past, always with something worth seeing beyond the boat. There are no cuts. Every shot is a smooth
 * function of time, and one shot eases into the next slowly enough to follow, so nothing jumps, shakes or lags behind the boat.
 */
import { SUN } from "../draw/sun";
import { SKY, openingHeight, type Opening } from "../openings";
import { clamp, lerp, mulberry, smooth } from "./kit";
import { Camera, Vector3 } from "./math";
import { AHEAD, type Voyage } from "./voyage";

const DEG = Math.PI / 180,
  TURN = Math.PI * 2,
  wrap = (a: number) => a - TURN * Math.round(a / TURN);
/** Starts and stops with no jerk. */
const ease = (u: number) => {
  const t = clamp(u);
  return t * t * t * (t * (6 * t - 15) + 10);
};
/** Unchanged while it is small, and never more than `most`, with no corner in between. */
const within = (n: number, most: number) =>
  n / (1 + (n / most) ** 6) ** (1 / 6);

/** One picture, described around the thing it shows. */
interface Look {
  /** What the camera moves around. */
  x: number;
  y: number;
  z: number;
  /** Direction from there to the camera: 0 for south of it, so looking north, and growing toward the east. */
  turn: number;
  /** How far away the camera is over the water, and how steeply it looks down at the thing. */
  away: number;
  down: number;
  /** Height of the picture in degrees, and how far the middle of the picture is below the horizon. */
  fov: number;
  dip: number;
  /** Aim this many metres beside the middle of the thing, to leave room in front of it. */
  leadX: number;
  leadZ: number;
  /** Look this far to the left of the thing, in radians. */
  aside: number;
  /** 1 when it shows the Baja, all of which must fit in the picture, 0 when it shows something else. */
  hull: number;
  /** 1 when the camera stands still and looks around, 0 when it moves around what it shows. */
  stand: number;
}

/** The boat as the camera sees it: its place and heading, and a heading averaged over the way behind and ahead, so the camera leans into bends early and never twitches. */
interface Ride {
  x: number;
  z: number;
  yaw: number;
  drift: number;
}
const nowhere = (): Ride => ({ x: 0, z: 0, yaw: 0, drift: 0 });
export type Kind =
  | "stand"
  | "chase"
  | "pass"
  | "side"
  | "around"
  | "high"
  | "wide"
  | "framed"
  | "hover"
  | "visit"
  | "hold";
interface Shot {
  kind: Kind;
  /** Seconds before the next one, once the change to this one is over. */ lasts: number;
  /** Seconds in all, with that change. */ total: number;
  /** What is lined up behind the boat. */ sight?: string;
  look(age: number, ride: Ride, out: Look): void;
}
interface Cue {
  shot: Shot;
  began: number;
}
interface Blend {
  began: number;
  lasts: number;
  turn: number;
  travel: number;
  /** Whether a flight that leaves out its middle is on the far side of it. */ over: boolean;
}
/** Looking for the shot to change to at time `at`: the ones to choose from, how many have been judged, and the best so far. */
interface Search {
  at: number;
  time: number;
  future: Ride[];
  shots: Shot[];
  done: number;
  best: Shot;
  change: Blend;
  score: number;
}

/** Something nice to have behind the boat. */
export interface Sight {
  id: string;
  /** Where it will be in some seconds. */ at(
    soon: number,
  ): readonly [x: number, z: number];
  /** How much it is worth, how far away it still looks like something, and how much room it takes. */ worth: number;
  far: number;
  wide?: number;
}
/** Something to go and look at, from a distance or from a fixed place. */
export interface Visit {
  id: string;
  where(): { x: number; y: number; z: number };
  distance: number;
  /** Side to look from, as `turn` above. */ turn?: number;
  eye?: readonly [x: number, y: number, z: number];
  toward?: number;
}

const blank = (): Look => ({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  away: 20,
  down: 0.2,
  fov: 38,
  dip: 0.1,
  leadX: 0,
  leadZ: 0,
  aside: 0,
  hull: 1,
  stand: 0,
});
const A = { x: 0, z: 0, yaw: 0, bend: 0 };

function rideAt(way: Voyage, s: number, out: Ride) {
  let sum = 0,
    all = 0;
  for (let i = 0; i < 15; i++) {
    const k = 1 - Math.cos(((i + 1) / 16) * TURN);
    way.at(s - 60 + i * 11, A);
    sum += A.yaw * k;
    all += k;
  }
  way.at(s, A);
  out.x = A.x;
  out.z = A.z;
  out.yaw = A.yaw;
  out.drift = sum / all;
  return out;
}

/** What a shot is made of: `right` and `back` are metres from the boat to the camera, `high` metres above the lake, `sky` where the horizon crosses the picture, from 0 in the middle to 1 at the top. */
interface Frame {
  right: number;
  back: number;
  high: number;
  fov: number;
  sky: number;
  lead: number;
}
function put(
  o: Look,
  x: number,
  z: number,
  turn: number,
  away: number,
  high: number,
  fov: number,
  sky: number,
  drift: number,
  lead: number,
) {
  o.x = x;
  o.y = 0.9;
  o.z = z;
  o.turn = turn;
  o.away = away;
  o.down = Math.atan2(high - 0.9, away);
  o.fov = fov;
  o.dip = Math.atan(sky * Math.tan((fov / 2) * DEG));
  o.leadX = -Math.sin(drift) * lead;
  o.leadZ = -Math.cos(drift) * lead;
  o.aside = o.stand = 0;
  o.hull = 1;
}

/** Where the camera stands for a picture. */
const place = (o: Look, out: Vector3) =>
  out.set(
    o.x + Math.sin(o.turn) * o.away,
    o.y + Math.tan(o.down) * o.away,
    o.z + Math.cos(o.turn) * o.away,
  );

/** Looking this way, as `turn`, the sun is ahead. */
const SUNNY = Math.atan2(-SUN[0], -SUN[2]);
/** Seconds that the dive from the opening to the Baja takes. */
const DIVE = 6.5;
/** Turning speed that the picture may reach while one shot becomes the next, in degrees per second. */
const SWING = 14;
/** Seconds that the picture stays as someone left it before the film takes over again, and while it still hangs above the shore. */
const HOLD = 8,
  HOLD_ABOVE = 3;
/** How far a drag across the shorter side of the window goes around the boat, and seconds that the picture glides on after a flick. */
const AROUND = 160 * DEG,
  GLIDE = 0.32;
/** How steeply the camera may be made to look down. Any steeper, and the shore and the sky are gone. */
const STEEPEST = 0.78;
/** A flight over more metres than FAR leaves out its middle: it goes LEG metres toward the end, and comes in over the last LEG metres, which takes LEAP seconds in all. */
const FAR = 1800,
  LEG = 600,
  LEAP = 8;
/** What dragging does: go around what the picture shows and rise above it, or, from the shore, look sideways and down. */
const AXES = ["turn", "tilt", "yaw", "pitch"] as const;
const LIMITS = {
  turn: [-Infinity, Infinity],
  yaw: [-1.3, 1.3],
  pitch: [-0.45, 0.45],
} satisfies Record<string, [least: number, most: number]>;
const none = () => ({ turn: 0, tilt: 0, yaw: 0, pitch: 0 });

export class Director {
  readonly camera = new Camera();
  /** What the picture shows now, and how far away it is. */
  readonly focus = new Vector3();
  distance = 60;
  kind: Kind = "stand";
  /** What is lined up behind the boat just now, if anything. */
  sight = "";
  private readonly random: () => number;
  private readonly ride = nowhere();
  /** The shot being left, the one being reached, and the change between them. */
  private from: Cue;
  private to: Cue;
  private blend: Blend = settled(-99);
  /** The last change from one shot to another, even if it now goes on underneath a new one. */
  private flight = this.blend;
  /** When the present shot is over, and the search for the next one. */
  private over: number;
  private search: Search | null = null;
  private readonly recent: Kind[] = [];
  private readonly seen = new Map<string, number>();
  /** How nice it is to look each way from where the boat will be, all around in equal steps, and the best of them. */
  private readonly views = new Float32Array(16);
  private best = 0;
  /** Shots since the last time all the way around the boat. */
  private since = 0;
  /** Until the camera has left the opening. */
  private fresh = true;
  /** While true, the camera stays in the opening instead of diving to the Baja. */
  waits = false;
  /**
   * What the person watching does to the picture. `now` follows `want`, at once under a finger and gently after a key or a button. `moved` is how far the finger
   * went since the last frame and `speed` how fast it goes, to glide on when it lets go. `fade` counts the seconds since the film began to take over again, and is negative until then.
   */
  private readonly hand = {
    now: none(),
    want: none(),
    moved: none(),
    speed: none(),
    zoom: 1,
    wantZoom: 1,
    held: false,
    direct: false,
    idle: 99,
    fade: 0,
  };
  /** Whether the shot is one that `freeze` made. */
  private frozen = false;
  /** How far `tilt` can go before the camera meets the water or looks down too steeply. */
  private readonly tilts: [least: number, most: number] = [-0.2, 0.9];
  /** When the last frame was, and how fast the picture changes by itself. */
  private last = 0;
  private readonly rate = { turn: 0, away: 0, down: 0, fov: 0, dip: 0 };
  private aimX = 0;
  private aimY = 0;
  private lookX = 0;
  private lookY = 0;
  private goal = 0;
  private lift = 0;
  private rising = 0;
  private wide = 1.6;
  private visiting: Visit | null = null;
  /** How many seconds from now the picture is that a shot is being asked for, so it knows where other boats will be. */
  private soon = 0;
  private readonly a = blank();
  private readonly b = blank();
  private readonly c = blank();
  /** Scratch for looking a few seconds ahead. */
  private readonly plan = {
    look: blank(),
    a: blank(),
    b: blank(),
    ride: nowhere(),
    blend: settled(0),
  };
  private readonly hit = new Vector3();

  /**
   * `boat` is the Baja: its way, and how far along it is. `top` gives the height of the ground, a roof or a boat at a place, now or in some seconds, and `room` how open the
   * water is there: about -30 is as close to a pier or a moored boat as the camera should go.
   */
  constructor(
    private readonly boat: { way: Voyage; s: number },
    private readonly sights: Sight[],
    private readonly top: (x: number, z: number, soon?: number) => number,
    private readonly room: (x: number, z: number) => number,
    /** How far the lake goes on in a direction, which is told like `turn`. */
    private readonly reach: (x: number, z: number, turn: number) => number,
    opening: Opening,
    seed: number,
  ) {
    this.random = mulberry(seed ^ 0x2f6e2b1);
    const { eye, toward } = opening,
      r = (a: number, b: number) => a + (b - a) * this.random();
    this.over = r(5, 5.8);
    this.from = this.to = {
      shot: this.lookout(
        eye,
        this.over,
        Math.atan2(eye[0] - toward[0], eye[2] - toward[1]),
        SKY,
      ),
      began: 0,
    };
  }

  // ---- What people do

  resize(width: number, height: number) {
    this.wide = width / height;
    this.camera.aspect = this.wide;
  }
  /** Where the pointer is, from -1 to 1 across and up. */
  point(x: number, y: number) {
    this.aimX = x;
    this.aimY = y;
  }
  /** Whether the camera still hangs high above the shore, where the film begins. */
  get opening() {
    return this.fresh;
  }
  get following() {
    return !this.visiting;
  }
  /** 1 while the camera stands on the shore and only turns, 0 when it moves with what it shows. */
  get standing() {
    return this.c.stand;
  }
  /** Whether the change from the shot before is over. */
  arrived(t: number) {
    return t - this.blend.began >= this.blend.lasts;
  }
  /** Whether the camera is about to choose its next shot, and looks where everything will be by then. */
  get choosing() {
    return this.search !== null;
  }
  /** Whether what the camera is lined up with is there: x, z and how wide the place is. The camera would jump if that turned up elsewhere now. */
  holds(x: number, z: number, wide: number) {
    const s = this.sights.find(({ id }) => id === this.sight),
      at = s?.at(0);
    return !!at && Math.hypot(at[0] - x, at[1] - z) < wide;
  }
  /** Be there at once, for when time stands still. */
  cut(t: number) {
    this.blend.began = t - this.blend.lasts;
    this.blend.over = true;
    this.over = t + this.to.shot.lasts;
    this.update(t, 0, true);
  }
  /** Goes on beyond the middle of a long flight, if it is time. Then the next picture shows another place. */
  leap(t: number) {
    const f = this.flight;
    if (f.travel <= FAR || f.over || t - f.began < f.lasts / 2) return false;
    return (f.over = true);
  }
  /** Half the width of a picture in radians, from its height in degrees. */
  private half(fov: number) {
    return Math.atan(Math.tan((fov / 2) * DEG) * this.wide);
  }

  /** Say whether a finger or the mouse button holds the picture. While it does, and for a while after, the film waits. */
  hold(on: boolean) {
    const h = this.hand;
    if (on === h.held) return;
    h.held = on;
    if (on) {
      // Take over where the camera is, even midway through a button or keyboard move.
      Object.assign(h.want, h.now);
      h.wantZoom = h.zoom;
      h.direct = true;
      Object.assign(h.moved, none());
      Object.assign(h.speed, none());
    }
  }
  /** Stop a picture that glides, as a finger on it does. */
  catch() {
    Object.assign(this.hand.speed, none());
  }
  /**
   * Move the picture by some pixels. Around the boat, its near side follows the finger, as if turning a model on a table: to the right the camera goes left, and down it rises.
   * From the shore the view itself follows the finger.
   */
  drag(dx: number, dy: number, height: number) {
    const h = this.hand,
      { stand } = this.c,
      around = (AROUND / (height * Math.min(1, this.wide))) * (1 - stand),
      look = ((this.camera.fov * DEG) / height) * stand;
    this.push("turn", -dx * around, ...LIMITS.turn);
    this.push("tilt", dy * around * 0.45, ...this.tilts);
    this.push("yaw", dx * look, ...LIMITS.yaw);
    this.push("pitch", -dy * look, ...LIMITS.pitch);
    if (!h.held) h.direct = false;
    h.idle = 0;
    h.fade = -1;
  }
  private push(
    axis: (typeof AXES)[number],
    by: number,
    least: number,
    most: number,
  ) {
    const { want, moved } = this.hand,
      to = clamp(
        want[axis] + by,
        Math.min(least, want[axis]),
        Math.max(most, want[axis]),
      );
    moved[axis] += to - want[axis];
    want[axis] = to;
  }
  zoom(factor: number) {
    const h = this.hand;
    h.wantZoom = clamp(h.wantZoom * factor, 0.4, this.visiting ? 6 : 14);
    if (!h.held) h.direct = false;
    h.idle = 0;
    h.fade = -1;
  }

  /** Go and look at something. */
  visit(v: Visit, t: number) {
    this.visiting = v;
    this.fresh = false;
    this.settle(t);
    const side = this.random() < 0.5 ? -1 : 1;
    if (v.eye) {
      this.go(this.lookout(v.eye, Infinity, v.toward), t);
      return;
    }
    const turn = v.turn ?? wrap(this.c.turn),
      away = v.distance,
      down = lerp(0.12, 0.3, smooth(30, 260, away));
    this.go(
      {
        kind: "visit",
        lasts: Infinity,
        total: Infinity,
        look: (age, _ride, o) => {
          const p = v.where();
          Object.assign(o, {
            x: p.x,
            y: p.y,
            z: p.z,
            turn: turn + side * 0.16 * (1 - Math.cos(age * 0.12)),
            away,
            down,
            fov: 36,
            dip: down - 0.02,
            leadX: 0,
            leadZ: 0,
            aside: 0,
            hull: 0,
            stand: 0,
          });
        },
      },
      t,
    );
  }

  /** Back to the Baja, in a moment or, for when time stands still, at once. */
  home(t: number, now = false) {
    const changed =
      this.visiting || this.frozen || Math.abs(this.hand.now.turn) > 0.02;
    this.settle(t);
    if (!changed) return;
    this.visiting = null;
    if (now) this.next(t);
    else this.over = t;
  }
  /** Give the picture back to the film. It goes on from the side of the boat where the camera is now, and slowly loses the rest. */
  private settle(t: number) {
    const h = this.hand,
      { turn } = h.now;
    // What lies beyond the steepest view doesn't show, so nothing would move until it is used up.
    for (const tilt of [h.now, h.want])
      tilt.tilt = clamp(tilt.tilt, ...this.tilts);
    Object.assign(h.speed, none());
    h.idle = 99;
    h.fade = 0;
    if (this.c.stand > 0 || !turn) return;
    const under = { ...this.blend },
      { shot, began } = this.leaving(t, under);
    if (began === t) {
      this.flight = under;
      this.blend = settled(t - 1);
    }
    this.from = this.to = {
      began,
      shot: {
        ...shot,
        look: (age, ride, o) => {
          shot.look(age, ride, o);
          o.turn += turn;
        },
      },
    };
    this.c.turn += turn;
    h.now.turn = h.want.turn = 0;
  }
  /** Stay beside the boat just as the camera is now, so that only the person moves it. What still moves by itself comes to rest gently. */
  private freeze() {
    const { c, ride, last } = this,
      at = { ...c },
      rate = { ...this.rate },
      along = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)],
      [u, v] = along(ride.drift),
      lead = c.leadX * u + c.leadZ * v,
      asideX = c.leadX - u * lead,
      asideZ = c.leadZ - v * lead;
    this.from = this.to = {
      began: last,
      shot: {
        kind: "hold",
        lasts: Infinity,
        total: Infinity,
        look: (age, now, o) => {
          const k = 0.6 * (1 - Math.exp(-Math.max(0, age) / 0.6)),
            [x, z] = along(now.drift);
          Object.assign(o, at, {
            x: now.x,
            z: now.z,
            turn: at.turn + rate.turn * k,
            away: Math.max(at.away * 0.6, at.away + rate.away * k),
            down: at.down + rate.down * k,
            fov: at.fov + rate.fov * k,
            dip: at.dip + rate.dip * k,
            leadX: x * lead + asideX,
            leadZ: z * lead + asideZ,
          });
        },
      },
    };
    this.blend = this.flight = settled(last - 1);
    this.over = Infinity;
    this.search = null;
    this.frozen = true;
  }

  /** Where the pointer's line meets the lake, or null when it points at the sky. */
  water(x: number, y: number, reach = 1500) {
    const {
      hit,
      camera: { position, ahead, right, up, aspect, lens },
    } = this;
    hit
      .copy(ahead)
      .addScaledVector(right, (x * aspect) / lens)
      .addScaledVector(up, y / lens)
      .normalize();
    if (hit.y > -1e-6) return null;
    const far = -position.y / hit.y;
    return far < reach ? hit.multiplyScalar(far).add(position) : null;
  }

  // ---- Shots

  /** Stay in one place and watch the bay, turning some of the way with the Baja while it crosses the picture. */
  private lookout(
    eye: readonly [number, number, number],
    lasts: number,
    toward = Math.PI,
    sky = 0.177,
  ): Shot {
    return {
      kind: "stand",
      lasts,
      total: lasts,
      look: (age, ride, o) => {
        const dx = eye[0] - ride.x,
          dz = eye[2] - ride.z,
          off = wrap(Math.atan2(dx, dz) - toward),
          away = Math.hypot(dx, dz),
          fov = lerp(44, 27, ease(age / 10));
        // Turn the head enough to follow, but leave the pier and the people in the picture, and never lose the boat.
        const half =
            this.half(fov - 44 + openingHeight(this.wide)) *
            lerp(0.6, 0.68, smooth(0.5, 1.5, this.wide)),
          rest = off - 0.6 * Math.tanh(off);
        put(o, ride.x, ride.z, toward + off, away, eye[1], fov, sky, 0, 0);
        o.aside = 0.03 * Math.sin(age * 0.17) - within(rest, half);
        o.stand = 1;
      },
    };
  }

  /** All that could come next, for a boat that will be at `ride`, `start` metres along its way. */
  private candidates(ride: Ride, start: number): Shot[] {
    const { random } = this,
      r = (a: number, b: number) => a + (b - a) * random(),
      list: Shot[] = [];
    /** Travel with the boat, from one frame to another, letting it drift a little forward and back in the picture as a real chase boat would. */
    const ride2 = (kind: Kind, lasts: number, a: Frame, b: Frame) => {
      const beat = r(0, 6),
        slow = TURN / r(11, 16),
        sway = kind === "pass" ? 0 : 1,
        shot: Shot = {
          kind,
          lasts,
          total: lasts + 7,
          look: (age, now, o) => {
            const u = 0.5 - 0.5 * Math.cos(Math.PI * clamp(age / shot.total)),
              k = Math.sin(age * slow + beat) * sway,
              right = lerp(a.right, b.right, u),
              back = lerp(a.back, b.back, u) + 1.5 * k;
            put(
              o,
              now.x,
              now.z,
              now.drift + Math.atan2(right, back),
              Math.hypot(right, back),
              lerp(a.high, b.high, u),
              lerp(a.fov, b.fov, u),
              lerp(a.sky, b.sky, u),
              now.drift,
              lerp(a.lead, b.lead, u) + 1.1 * k,
            );
          },
        };
      list.push(shot);
    };
    /** Travel with the boat, but keep to a compass direction, turning slowly around it. The turning builds up over about `gently` seconds, so it does not add to the turn that brings the camera here. With `low`, the boat rather than the horizon keeps its place: that far below the middle of the picture. */
    const orbit = (
      kind: Kind,
      lasts: number,
      from: number,
      rate: number,
      away: [number, number],
      high: [number, number],
      fov: number,
      sky: number,
      lead: number,
      gently: number,
      low?: number,
    ) => {
      const shot: Shot = {
        kind,
        lasts,
        total: lasts + 6,
        look: (age, now, o) => {
          const u = 0.5 - 0.5 * Math.cos(Math.PI * clamp(age / shot.total));
          put(
            o,
            now.x,
            now.z,
            from + rate * (age - gently * (1 - Math.exp(-age / gently))),
            lerp(away[0], away[1], u),
            lerp(high[0], high[1], u),
            fov,
            sky,
            now.drift,
            lead,
          );
          if (low !== undefined)
            o.dip = o.down - Math.atan(low * Math.tan((fov / 2) * DEG));
        },
      };
      list.push(shot);
    };
    for (const side of [-1, 1]) {
      {
        const back = r(10.5, 13.5);
        ride2(
          "chase",
          r(8, 12),
          {
            right: side * r(3, 7),
            back: back + 2.5,
            high: r(3.6, 4.6),
            fov: 40,
            sky: r(0.22, 0.32),
            lead: 11,
          },
          {
            right: side * r(-3, 6),
            back,
            high: r(2.8, 3.8),
            fov: 40,
            sky: r(0.2, 0.3),
            lead: 11,
          },
        );
      }
      // The boat overtakes the camera, or the camera slowly overtakes the boat.
      {
        const away = side * r(10.5, 13);
        ride2(
          "pass",
          r(9, 11),
          {
            right: away,
            back: -r(11, 14),
            high: r(1.5, 2.4),
            fov: 36,
            sky: r(0.12, 0.2),
            lead: 0,
          },
          {
            right: away * 1.05,
            back: r(11, 15),
            high: r(2, 3.4),
            fov: 38,
            sky: r(0.16, 0.24),
            lead: 5,
          },
        );
      }
      {
        const away = side * r(10.5, 13);
        ride2(
          "pass",
          r(9, 11),
          {
            right: away,
            back: r(10, 14),
            high: r(2, 3.4),
            fov: 38,
            sky: r(0.16, 0.24),
            lead: 5,
          },
          {
            right: away * 0.9,
            back: -r(10, 14),
            high: r(1.5, 2.2),
            fov: 35,
            sky: r(0.1, 0.2),
            lead: 0,
          },
        );
      }
      {
        const away = side * r(12, 15);
        ride2(
          "side",
          r(8, 12),
          {
            right: away,
            back: r(-5, 7),
            high: r(1.7, 3.2),
            fov: 34,
            sky: r(0.1, 0.22),
            lead: 2.5,
          },
          {
            right: away * r(0.86, 1),
            back: r(-6, 6),
            high: r(1.6, 2.6),
            fov: 34,
            sky: r(0.1, 0.22),
            lead: 2.5,
          },
        );
      }
      {
        const rate = r(9, 10.4) * DEG * side;
        orbit(
          "around",
          TURN / Math.abs(rate) - 6,
          this.c.turn,
          rate,
          [r(14, 16), r(13.6, 15.4)],
          [r(2.9, 3.8), r(3.6, 5.2)],
          38,
          r(0.2, 0.3),
          1,
          4,
        );
      }
      orbit(
        "high",
        r(10, 14),
        this.best + side * r(0, 60) * DEG,
        side * r(1, 2.4) * DEG,
        [r(30, 40), r(23, 30)],
        [r(10, 15), r(7, 10)],
        36,
        0,
        9,
        1,
        r(0.3, 0.46),
      );
    }
    for (let i = 0; i < 3; i++)
      orbit(
        "wide",
        r(9, 13),
        this.best + r(-55, 55) * DEG,
        r(-1.4, 1.4) * DEG,
        [r(21, 29), r(18, 24)],
        [r(2.8, 5.4), r(2.6, 4.4)],
        31,
        r(0.1, 0.22),
        6,
        1,
      );
    // Line the boat up with something in the distance, a little to one side of it.
    for (const s of this.sights) {
      const [x, z] = s.at(6),
        d = Math.hypot(x - ride.x, z - ride.z);
      if (d < 80 || d > s.far) continue;
      const off = (random() < 0.5 ? -1 : 1) * r(5, 10) * DEG,
        away = [r(14, 19), r(13, 17)],
        high = [r(2, 4), r(1.8, 3.2)],
        fov = r(28, 34),
        sky = r(0.08, 0.2);
      list.push({
        kind: "framed",
        lasts: r(8, 12),
        total: 16,
        sight: s.id,
        look: (age, now, o) => {
          const [sx, sz] = s.at(this.soon),
            u = smooth(0, 16, age);
          put(
            o,
            now.x,
            now.z,
            Math.atan2(now.x - sx, now.z - sz) + off,
            lerp(away[0], away[1], u),
            lerp(high[0], high[1], u),
            fov,
            sky,
            now.drift,
            2,
          );
        },
      });
    }
    // Slow down, stop above the water, and watch it go by and on across the bay.
    for (const side of [-1, 1])
      for (const wait of [6, 7.2]) {
        let s = start;
        for (let i = 0; i < wait * 2; i++) s += this.boat.way.pace(s) * 0.5;
        if (s > this.boat.way.end - 20) continue;
        this.boat.way.at(s + 10, A);
        const off = side * r(36, 44),
          x = A.x + Math.cos(A.yaw) * off,
          z = A.z - Math.sin(A.yaw) * off,
          high = r(1.8, 3.6),
          fov = r(23, 26),
          sky = r(0.12, 0.24);
        list.push({
          kind: "hover",
          lasts: r(5, 7),
          total: 13,
          look: (_age, now, o) => {
            const dx = x - now.x,
              dz = z - now.z,
              away = Math.hypot(dx, dz);
            put(
              o,
              now.x,
              now.z,
              Math.atan2(dx, dz),
              away,
              high,
              fov,
              sky,
              now.drift,
              3,
            );
          },
        });
      }
    return list;
  }

  /** What is being left: the present shot or, in the middle of a change, that change going on underneath, so nothing jolts. */
  private leaving(t: number, blend = { ...this.blend }): Cue {
    const { from, to } = this;
    if (t - blend.began >= blend.lasts) return to;
    return {
      began: t,
      shot: {
        kind: to.shot.kind,
        lasts: 0,
        total: 0,
        look: (age, ride, o) =>
          mix(from, to, blend, t + age, ride, o, blank(), blank()),
      },
    };
  }

  /** How to get to a shot: how long to take, and which way around the boat. `future` holds the boat's places, one a second from now. */
  private change(from: Cue, shot: Shot, t: number, future: Ride[]): Blend {
    const a = blank(),
      b = blank(),
      p = new Vector3(),
      q = new Vector3(),
      n = Math.min(future.length - 1, 7);
    let turn = 0,
      swing = 0,
      step = 0;
    for (let i = n; i >= 0; i--) {
      // from the end backward, to turn the shorter way in the end
      this.soon = i;
      from.shot.look(t + i - from.began, future[i], a);
      shot.look(i, future[i], b);
      turn =
        i === n ? wrap(b.turn - a.turn) : wrap(b.turn - a.turn - turn) + turn;
      swing = Math.max(swing, Math.abs(turn));
      step = Math.max(step, place(a, p).distanceTo(place(b, q)));
    }
    this.soon = 0;
    const travel = Math.hypot(b.x - a.x, b.z - a.z);
    if (travel > FAR) step = 2 * LEG;
    let lasts = clamp(
      Math.max((1.875 * swing) / (SWING * DEG), 0.95 * Math.sqrt(step)),
      5.5,
      14,
    );
    // After a long wait the boat may be far away. Then the dive takes longer instead of going faster.
    if (this.fresh) lasts = Math.max(DIVE, 0.28 * Math.sqrt(step));
    else if (travel > FAR) lasts = LEAP;
    else if (shot.kind === "hover") lasts = 7;
    else if (this.visiting || (travel > 60 && from.shot.kind !== "stand"))
      // Over kilometres it takes longer, but not much, because it also flies higher.
      lasts =
        clamp(3 + step / 110, 3.5, 9) +
        2.2 * Math.log(Math.max(1, travel / 660));
    shot.total = lasts + shot.lasts;
    return { began: t, lasts, turn, travel, over: false };
  }

  /** How good the picture will be over the next seconds, on the way to this shot and in it. */
  private judge(
    from: Cue,
    shot: Shot,
    blend: Blend,
    t: number,
    future: Ride[],
  ) {
    const o = blank(),
      a = blank(),
      b = blank(),
      { recent, seen, c } = this,
      to = { shot, began: t },
      found = new Map<string, number>(),
      way = { ...blend },
      p = new Vector3(),
      v = new Vector3(),
      last = new Vector3(),
      lastV = new Vector3(),
      q = new Vector3();
    let sum = 0,
      n = 0,
      before = 0,
      rate = 0,
      spin = 0,
      twist = 0,
      push = 0;
    for (let i = 0; i < future.length; i++) {
      this.soon = i;
      way.over = i > way.lasts / 2;
      mix(from, to, way, t + i, future[i], o, a, b);
      place(o, p);
      v.copy(p).sub(last);
      const gaze =
          Math.atan2(p.x - o.x - o.leadX, p.z - o.z - o.leadZ) + o.aside,
        turned = wrap(gaze - before) / DEG;
      if (i > 0) spin = Math.max(spin, Math.abs(turned));
      if (i > 1) {
        twist = Math.max(twist, Math.abs(turned - rate));
        push = Math.max(push, lastV.sub(v).length());
      }
      before = gaze;
      rate = turned;
      // On the way out from the opening the camera is fast, and the boats at their moorings are narrow, so look between these places too.
      const parts = c.stand > 0.5 && i > 0 && i < 16 ? 5 : 1;
      for (let k = 1; k <= parts; k++) {
        q.lerpVectors(last, p, k / parts);
        if (this.top(q.x, q.z, i - 1 + k / parts) + 2 > q.y)
          sum -= parts > 1 ? 5 : 2;
      }
      last.copy(p);
      lastV.copy(v);
      if (p.y < 14 && this.room(p.x, p.z) < -30) sum -= c.stand > 0.5 ? 0 : 4;
      const now = clamp((i - 2) / 4),
        half = this.half(o.fov) * 0.86;
      n += now;
      // Toward the sun it glitters, which is lovely once in a while.
      sum +=
        now *
        (this.view(gaze) +
          0.4 *
            Math.exp(-((wrap(gaze - SUNNY) / 0.5) ** 2)) *
            (1 - (seen.get("sun") ?? 0)));
      for (const s of this.sights) {
        const [sx, sz] = s.at(i),
          dx = sx - p.x,
          dz = sz - p.z,
          d = Math.hypot(dx, dz),
          near = (s.wide ?? 8) + 10;
        if (d < near && p.y < 14) sum -= 6;
        if (d > s.far || d < near + 18) continue;
        const off = Math.abs(wrap(Math.atan2(-dx, -dz) - gaze));
        if (off < half)
          found.set(
            s.id,
            (found.get(s.id) ?? 0) +
              now * s.worth * (1 - 0.6 * smooth(s.far * 0.3, s.far, d)),
          );
      }
    }
    this.soon = 0;
    for (const [id, worth] of found) sum += worth * (1.1 - (seen.get(id) ?? 0));
    // Nothing that spins the picture or throws the camera about.
    let score =
      sum / Math.max(1, n) -
      0.03 * Math.max(0, spin - 13) ** 2 -
      0.05 * Math.max(0, twist - 7) ** 2 -
      0.06 * Math.max(0, push - 7) ** 2;
    const swing = Math.abs(blend.turn) / DEG;
    // From a pier, sail out toward the boat rather than around it.
    score -=
      shot.kind === "around"
        ? 0
        : (c.stand > 0.5 ? 3 : 0.4) * smooth(30, 150, swing);
    if (c.stand > 0.5 && shot.kind === "hover") score -= 9;
    score +=
      { chase: 0.3, pass: 0.35, side: 0.45, wide: -0.3, framed: -0.15 }[
        shot.kind as string
      ] ?? 0;
    if (shot.kind === recent[0]) score -= shot.kind === "framed" ? 0.5 : 1.4;
    if (shot.kind === recent[1]) score -= 0.5;
    if (shot.kind === "hover") score += recent.includes("hover") ? -2 : 0.75;
    // All the way around, once every few shots.
    if (shot.kind === "around" && !this.fresh)
      score += this.since < 3 ? -9 : -0.3 + 0.4 * (this.since - 2);
    return score + this.random() * 0.5;
  }

  /** Look around from a place: water that goes on for long is good, and so is light that falls on things from behind the camera. */
  private survey({ x, z }: Ride) {
    const { views } = this,
      step = TURN / views.length;
    for (let i = 0; i < views.length; i++)
      views[i] =
        0.65 * smooth(200, 2400, this.reach(x, z, i * step)) -
        0.35 * Math.cos(i * step - SUNNY);
    this.best = views.indexOf(Math.max(...views)) * step;
  }
  private view(turn: number) {
    const { views } = this,
      n = views.length,
      u = (((turn / TURN) % 1) + 1) * n,
      i = Math.floor(u);
    return lerp(views[i % n], views[(i + 1) % n], u - i);
  }

  /** Begin to look for what comes next, `time` seconds before it is needed. Judging it all takes longer than one picture may, so `weigh` spreads it over those before. */
  private seek(t: number, time: number) {
    const { way } = this.boat,
      future: Ride[] = [],
      start = this.boat.s + way.pace(this.boat.s) * time;
    let s = start;
    for (let i = 0; i < 21; i++) {
      future.push(
        rideAt(way, Math.min(s, this.boat.s + AHEAD - 70), nowhere()),
      );
      s += way.pace(s) * 0.5;
      s += way.pace(s) * 0.5;
    }
    this.survey(future[8]);
    // The dive ends in a turn all the way around the boat.
    const all = this.candidates(future[0], start),
      shots = this.fresh ? all.filter((s) => s.kind === "around") : all;
    this.search = {
      at: t + time,
      time,
      future,
      shots,
      done: 0,
      best: shots[0],
      change: this.blend,
      score: -Infinity,
    };
  }

  /** Judge some more of the shots, up to number `n`. */
  private weigh(n: number) {
    const f = this.search!;
    for (; f.done < Math.min(n, f.shots.length); f.done++) {
      const shot = f.shots[f.done],
        change = this.change(this.leaving(f.at), shot, f.at, f.future),
        score = this.judge(this.leaving(f.at), shot, change, f.at, f.future);
      if (score > f.score) Object.assign(f, { best: shot, change, score });
    }
  }

  /** Start easing into the best shot found. */
  private next(t: number) {
    if (!this.search) this.seek(t, 0);
    this.weigh(Infinity);
    const { best, change } = this.search!;
    change.began = t;
    this.start(this.leaving(t), best, change);
    this.fresh = false;
    this.recent.unshift(best.kind);
    this.recent.length = Math.min(this.recent.length, 5);
    this.since = best.kind === "around" ? 0 : this.since + 1;
  }

  private go(shot: Shot, t: number) {
    const from = this.leaving(t);
    this.start(from, shot, this.change(from, shot, t, [this.ride]));
  }
  private start(from: Cue, shot: Shot, blend: Blend) {
    this.search = null;
    this.frozen = false;
    this.over = blend.began + shot.total;
    this.from = from;
    this.to = { shot, began: blend.began };
    this.blend = this.flight = blend;
    if (shot.kind !== "stand") this.mark(shot);
  }

  /** Remember what this shot shows, so the next ones show something else. */
  private mark(shot: Shot) {
    const { seen } = this,
      o = blank();
    shot.look(5, this.ride, o);
    const x = o.x + Math.sin(o.turn) * o.away,
      z = o.z + Math.cos(o.turn) * o.away,
      half = this.half(o.fov);
    for (const [k, v] of seen) seen.set(k, v * 0.72);
    if (Math.abs(wrap(o.turn - SUNNY)) < 0.5) seen.set("sun", 1);
    for (const s of this.sights) {
      const [sx, sz] = s.at(5);
      if (
        Math.hypot(sx - x, sz - z) < s.far &&
        Math.abs(wrap(Math.atan2(x - sx, z - sz) - o.turn)) < half
      )
        seen.set(s.id, 1);
    }
  }

  // ---- Every frame

  /** Place the camera for time `t`. With `still`, settle at once. */
  update(t: number, dt: number, still = false) {
    const { boat, ride, hand: h, camera, c } = this;
    rideAt(boat.way, boat.s, ride);
    // While someone moves the picture the film leaves it alone, except that a long flight goes on to its end.
    if (h.held) h.idle = 0;
    else h.idle += dt;
    const busy = h.idle <= (this.fresh ? HOLD_ABOVE : HOLD);
    if (
      busy &&
      !still &&
      !this.frozen &&
      !this.fresh &&
      !this.visiting &&
      !c.stand &&
      (this.arrived(t) ||
        (this.blend.travel <= 60 && this.from.shot.kind !== "stand"))
    )
      this.freeze();
    if (!busy && h.fade < 0 && !this.visiting) {
      const { frozen } = this;
      this.settle(t);
      if (frozen) this.over = t + 0.6;
    }
    if (still || this.visiting || busy || (this.fresh && this.waits))
      this.search = null;
    else {
      if (!this.search && t > this.over - 0.6)
        this.seek(t, Math.max(this.over - t, 0.25));
      if (this.search) {
        const { at, time, shots } = this.search;
        this.weigh(Math.ceil(shots.length * (1 - (at - t) / time)));
        if (t >= at) this.next(t);
      }
    }
    const { blend, rate, last } = this,
      {
        turn: turnWas,
        away: awayWas,
        down: downWas,
        fov: fovWas,
        dip: dipWas,
      } = c;
    mix(this.from, this.to, blend, t, ride, c, this.a, this.b);
    if (t > last) {
      const k = still ? 0 : 1 / (t - last);
      rate.turn = wrap(c.turn - turnWas) * k;
      rate.away = (c.away - awayWas) * k;
      rate.down = (c.down - downWas) * k;
      rate.fov = (c.fov - fovWas) * k;
      rate.dip = (c.dip - dipWas) * k;
    }
    this.last = t;
    this.kind = this.to.shot.kind;
    this.sight = this.to.shot.sight ?? "";

    // The person's own moves: under the finger, then gliding on, and in the end slipping away.
    const { now, want, moved, speed } = h,
      quick = still || h.direct ? 1 : 1 - Math.exp(-dt * 7),
      slow = still ? 1 : 1 - Math.exp(-dt * 2.2);
    if (h.fade >= 0) h.fade += dt;
    const left =
      h.fade < 0 ? 1 : still ? 0 : Math.exp((-dt * smooth(0, 3, h.fade)) / 1.3);
    h.wantZoom **= left;
    for (const a of AXES) {
      if (h.held)
        speed[a] +=
          (clamp(moved[a] / Math.max(dt, 0.004), -6, 6) - speed[a]) *
          (1 - Math.exp(-dt / 0.04));
      else if (speed[a]) {
        this.push(
          a,
          speed[a] * GLIDE * (1 - Math.exp(-dt / GLIDE)),
          ...(a === "tilt" ? this.tilts : LIMITS[a]),
        );
        speed[a] *= Math.exp(-dt / GLIDE);
      }
      moved[a] = 0;
      want[a] *= left;
      now[a] += (want[a] - now[a]) * quick;
    }
    h.zoom *= (h.wantZoom / h.zoom) ** quick;
    this.lookX += (this.aimX - this.lookX) * slow;
    this.lookY += (this.aimY - this.lookY) * slow;

    // Narrow screens stand back and see a little more. Zooming far out also rises above the water.
    const loose = 1 - c.stand,
      narrow = smooth(1.45, 0.5, this.wide),
      closer = h.zoom ** c.stand,
      fov = clamp((c.fov + narrow * 13) * closer, 8, 75),
      zoom = h.zoom ** loose,
      half = Math.tan((fov / 2) * DEG) * this.wide;
    // From the side the Baja is long, so stand far enough away for all of it.
    const turn = c.turn + (now.turn - this.lookX * 0.07) * loose,
      across = Math.sin(turn - ride.yaw),
      along = Math.cos(turn - ride.yaw),
      long = c.hull * Math.hypot(3.9 * across, 1.6 * along),
      back = c.away * lerp(1, 1.45, narrow * loose),
      away = back * (1 + (long / (0.72 * half * back)) ** 8) ** (1 / 8) * zoom,
      far = smooth(Math.log(1.4), Math.log(9), Math.log(zoom));
    const slope = lerp(c.down, Math.max(c.down, 0.33), far),
      least = Math.min(c.down, 0.012),
      down =
        c.stand > 0.999
          ? c.down
          : clamp(
              slope + (now.tilt - this.lookY * 0.022) * loose,
              least,
              STEEPEST,
            ),
      x = c.x + Math.sin(turn) * away,
      z = c.z + Math.cos(turn) * away;
    this.tilts[0] = least - slope;
    this.tilts[1] = STEEPEST - slope;
    let high = c.y + Math.tan(down) * away;
    // Keep above waves, roofs, trees and masts: look along the way for the next four seconds, glide up well before them, and come down gently.
    let need = 1.15 - high;
    for (let i = 0; i < 4; i++)
      need = Math.max(
        need,
        this.top(x + 8 * Math.cos(i * 1.571), z + 8 * Math.sin(i * 1.571)) +
          1.9 -
          high,
      );
    if (!still) {
      const { look: o, a, b, ride: then, blend: way } = this.plan,
        v = boat.way.pace(boat.s);
      for (let i = 0; i < 24; i++) {
        const soon = (this.soon = i / 6);
        rideAt(boat.way, boat.s + v * soon, then);
        mix(
          this.from,
          this.to,
          Object.assign(way, blend),
          t + soon,
          then,
          o,
          a,
          b,
        );
        const r = (o.away * away) / c.away,
          k = o.turn + turn - c.turn;
        need = Math.max(
          need,
          (this.top(o.x + Math.sin(k) * r, o.z + Math.cos(k) * r, soon) +
            1.9 -
            o.y -
            Math.tan(o.down) * r) *
            smooth(4, 1.4, soon),
        );
      }
      this.soon = 0;
    }
    // Leaving a pier it rises first, like a crane, and then sails out over the boats at their moorings.
    const free = Math.min(
      1,
      this.to.shot.kind === "stand"
        ? loose * 8
        : Math.max(loose * 8, smooth(0, 1, t - blend.began)),
    );
    need = Math.max(0, need) * free;
    if (still) {
      this.goal = this.lift = need;
      this.rising = 0;
    } else {
      const w = need > this.lift ? 3.6 : 1.3,
        n = Math.ceil(dt * 120),
        d = dt / n;
      for (let i = 0; i < n; i++) {
        this.goal += (need - this.goal) * w * d;
        this.rising +=
          ((this.goal - this.lift) * w * w - 2 * w * this.rising) * d;
        this.lift += this.rising * d;
      }
    }
    high += this.lift;
    camera.position.set(x, high, z);
    const steep =
      down +
      (Math.atan2(high - c.y, away) -
        Math.atan2(high - this.lift - c.y, away)) *
        free;
    // The boat keeps its place in the picture whatever the shape of the screen, and so does the horizon when the camera stands on a pier.
    const plain = fov / closer,
      tall = (angle: number) => Math.tan((angle / 2) * DEG),
      horizon =
        c.down - Math.atan((Math.tan(c.dip) * tall(plain)) / tall(c.fov));
    const lead = Math.min(3, zoom),
      level =
        steep -
        lerp(((c.down - c.dip) * plain) / c.fov, horizon, c.stand) +
        (now.pitch - this.lookY * 0.02) * c.stand;
    // Nor does the end of it that is nearest dip below the edge.
    const under =
        c.hull *
        loose *
        (Math.atan2(
          high,
          Math.max(2, away - Math.hypot(3.7 * along, 1.4 * across)),
        ) -
          Math.atan(0.88 * Math.tan((fov / 2) * DEG)) -
          level),
      dip = level + (under + Math.hypot(under, 0.03 * loose)) / 2;
    // Leave room ahead of the boat, but not so much that its stern comes near the edge of the picture.
    const toBoat = Math.atan2(x - c.x, z - c.z),
      ahead = within(
        wrap(
          Math.atan2(x - c.x - c.leadX * lead, z - c.z - c.leadZ * lead) -
            toBoat,
        ),
        Math.max(
          Math.atan(0.08 * half),
          Math.atan(0.83 * half) -
            Math.atan(long / Math.max(2, away - 3.7 * c.hull * along)),
        ),
      );
    camera.pitch = -clamp(dip, -0.5, 1.3);
    camera.yaw =
      toBoat + ahead + c.aside + (now.yaw - this.lookX * 0.07) * c.stand;
    camera.fov = fov;
    camera.near = clamp(away * 0.04, 0.3, 4);
    camera.update();
    this.focus.set(c.x, c.y, c.z);
    this.distance = away;
  }
}

/** A change that was over long ago. */
const settled = (began: number): Blend => ({
  began,
  lasts: 1,
  turn: 0,
  travel: 0,
  over: true,
});
/** The picture at a moment of the change from one shot to another. The boat moves steadily from its place in the first picture to its place in the second. */
function mix(
  from: Cue,
  to: Cue,
  blend: Blend,
  t: number,
  ride: Ride,
  out: Look,
  a: Look,
  b: Look,
) {
  const w = ease((t - blend.began) / blend.lasts);
  const { travel, over } = blend,
    far = travel > FAR,
    // Until it has left out the middle, a long flight never gets to its end.
    along = far ? +over + ((w - +over) * 2 * LEG) / travel : w;
  to.shot.look(t - to.began, ride, b);
  if (along >= 1) {
    Object.assign(out, b);
    return;
  }
  from.shot.look(t - from.began, ride, a);
  // Keep going around the same side even if the other way becomes shorter meanwhile. On long flights, rise and look down from farther away.
  const turn = wrap(b.turn - a.turn - blend.turn) + blend.turn,
    middle = 4 * w * (1 - w),
    rise = middle * smooth(60, 300, travel);
  blend.turn = turn;
  out.x = lerp(a.x, b.x, along);
  out.y = lerp(a.y, b.y, along);
  out.z = lerp(a.z, b.z, along);
  out.turn = a.turn + turn * w;
  out.away =
    a.away * (b.away / a.away) ** w + rise * (far ? 2 * LEG : travel) * 0.22;
  out.down = lerp(a.down, b.down, w) + rise * 0.2;
  out.fov = lerp(a.fov, b.fov, w);
  out.dip = lerp(a.dip, b.dip, w) + rise * 0.16;
  out.leadX = lerp(a.leadX, b.leadX, w);
  out.leadZ = lerp(a.leadZ, b.leadZ, w);
  out.aside = lerp(a.aside, b.aside, w);
  out.hull = lerp(a.hull, b.hull, w);
  out.stand = lerp(a.stand, b.stand, w);
}
