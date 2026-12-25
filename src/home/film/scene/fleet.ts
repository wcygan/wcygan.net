/** Puts the traffic on screen: hulls, crews, sails, tow ropes, wakes and spray. */
import { ON } from "../draw/codes";
import type { View } from "../draw/view";
import { SCOWS, SLOOP, type Rig, type ScowClass } from "./sail";
import type { Cloth, Patch } from "./cloth";
import type { Copies } from "./copies";
import type { Seat } from "./hull";
import { DETAIL, clamp, lerp, mulberry } from "./kit";
import * as THREE from "./math";
import type { Lite, Made } from "./models";
import {
  HAT,
  J,
  VEST,
  hold,
  person,
  pose,
  sit,
  stand,
  steer,
  wave,
  type Crowd,
  type Look,
  type Person,
} from "./people";
import { CELL, KITE_COUNT, SAILS } from "./prints";
import {
  Moored,
  Racer,
  Rafted,
  Sailer,
  Towed,
  type Craft,
  type Fleet,
  type Kind,
  type Sailing,
} from "./traffic";
import type { HullFoam, Spray, Wakes, WakeStyle } from "./wakes";
import type { Wind } from "./wind";

const WAKE: Partial<Record<Kind, WakeStyle>> = {
  baja: { width: 2.3, spread: 1.9, life: 19, wash: 1 },
  mail: { width: 5, spread: 1.15, life: 26, wash: 0.42 },
  ski: { width: 2.4, spread: 1.5, life: 15, wash: 0.95 },
  bowrider: { width: 2.1, spread: 1.4, life: 15, wash: 0.9 },
  woodie: { width: 2.0, spread: 1.2, life: 16, wash: 0.7 },
  jetski: { width: 1.0, spread: 0.75, life: 8, wash: 0.95 },
  fishing: { width: 1.7, spread: 0.8, life: 11, wash: 0.7 },
  pontoon: { width: 2.4, spread: 0.6, life: 12, wash: 0.4 },
  A: { width: 1.9, spread: 0.42, life: 9, wash: 0.3 },
  E: { width: 1.6, spread: 0.38, life: 8, wash: 0.26 },
  C: { width: 1.5, spread: 0.34, life: 7, wash: 0.22 },
  sail: { width: 1.5, spread: 0.36, life: 9, wash: 0.22 },
  skier: { width: 0.6, spread: 0.32, life: 5, wash: 0.95 },
  tube2: { width: 1.5, spread: 0.3, life: 3, wash: 0.7 },
  tube3: { width: 1.7, spread: 0.3, life: 3, wash: 0.75 },
};

/** Where white water starts along each hull, as a share of its length from the bow, and how far it fans out. */
const FOAM: Partial<Record<Kind, [start: number, fan: number]>> = {
  baja: [0.3, 0.26],
  ski: [0.22, 0.24],
  bowrider: [0.22, 0.22],
  woodie: [0.2, 0.17],
  jetski: [0.3, 0.3],
  fishing: [0.25, 0.2],
  pontoon: [0.08, 0.05],
  mail: [0.03, 0.07],
  A: [0.12, 0.06],
  E: [0.12, 0.06],
  C: [0.12, 0.05],
  sail: [0.1, 0.05],
  tube2: [0.1, 0.35],
  tube3: [0.1, 0.35],
};

/** Some old boats have tan sails. */
const TANNED: Record<string, number> = { "sail-3": 0x935a47 };

const sails = (c: Craft) => c instanceof Racer || c instanceof Sailer;

interface Afloat {
  craft: Craft;
  node: THREE.Carrier;
  slot: number | null;
  wake: number | null;
  foam: number | null;
  owed: number;
}
interface Sails {
  /** Its boom's number among the copies. */ boom: number;
  craft: Sailing;
  node: THREE.Carrier;
  rig: Rig;
  main: Patch;
  jib: Patch | null;
  kite: Patch | null;
  /** Whether it was in the last picture. */
  seen: boolean;
}
interface Rope {
  tube: Towed;
  boat: THREE.Carrier;
  node: THREE.Carrier;
  patch: Patch;
  /** Where it ends, as seen from whoever hangs on it. */
  end: THREE.Vector3;
  /** The bar that a skier holds, among the copies. */
  bar: number | null;
}

export class FleetView {
  readonly nodes = new Map<string, THREE.Carrier>();
  private readonly afloat: Afloat[] = [];
  private readonly sails: Sails[] = [];
  private readonly ropes: Rope[] = [];
  /** Numbers among the copies: the Baja's parts, and the name on the mail boat. */
  private readonly baja: {
    hull: number;
    propeller: number;
    wheel: number;
  };
  private readonly board: number;
  private spin = 0;
  private readonly e = new THREE.Euler();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(
    private readonly d: {
      baja: Lite;
      made: Record<string, Made>;
      cloth: Cloth;
      wakes: Wakes;
      foam: HullFoam;
      spray: Spray;
      crowd: Crowd;
      copies: Copies;
      fleet: Fleet;
      wind: Wind;
    },
  ) {
    const { cloth, wakes, crowd, copies, fleet } = d,
      random = mulberry(77);
    for (const tube of fleet.tubes)
      this.ropes.push({
        tube,
        boat: { matrixWorld: new THREE.Matrix4() },
        node: { matrixWorld: new THREE.Matrix4() },
        patch: cloth.add(2, 12, CELL.plain, 0xf4e04a, 0),
        end: new THREE.Vector3(0, 0.32, -0.92),
        bar: tube.kind === "skier" ? copies.add("spar") : null,
      });
    for (const craft of fleet.all) {
      const node = { matrixWorld: new THREE.Matrix4() };
      this.nodes.set(craft.id, node);
      const style = WAKE[craft.kind],
        moving = !(craft instanceof Moored || craft instanceof Rafted);
      this.afloat.push({
        craft,
        node,
        slot:
          craft.kind === "baja"
            ? null
            : copies.add(craft.kind, undefined, craft.color),
        wake: style && moving ? wakes.add(style) : null,
        foam:
          moving && FOAM[craft.kind]
            ? d.foam.add(craft.beam, craft.length, ...FOAM[craft.kind]!)
            : null,
        owed: 0,
      });
      if (!craft.id.startsWith("mooring-"))
        this.crew(craft, node, crowd, random);
    }
    this.baja = {
      hull: copies.add("baja"),
      propeller: copies.add("baja-propeller"),
      wheel: copies.add("baja-wheel"),
    };
    this.board = copies.add("board");

    const used = { A: 0, E: 0, C: 0 };
    fleet.sails.forEach((craft, i) => {
      const scow = craft instanceof Racer ? (craft.kind as ScowClass) : null,
        rig = scow ? SCOWS[scow].rig : SLOOP,
        color = scow ? 0xfbfaf5 : (TANNED[craft.id] ?? 0xfbfaf5),
        // Each racer has a number on its sail.
        cell = scow
          ? SAILS[scow][used[scow]++ % SAILS[scow].length]
          : CELL.plain;
      this.sails.push({
        boom: copies.add("spar"),
        craft,
        node: this.nodes.get(craft.id)!,
        rig,
        main: cloth.add(8, 6, cell, scow ? 0xffffff : color, 0.9),
        jib: rig.jib ? cloth.add(6, 4, CELL.plain, color, 0.9) : null,
        kite: rig.kite
          ? cloth.add(10, 9, CELL.kites + (i % KITE_COUNT), 0xffffff, 1)
          : null,
        seen: false,
      });
    });
    for (const r of this.ropes) {
      r.boat = this.nodes.get(r.tube.boat.id)!;
      r.node = this.nodes.get(r.tube.id)!;
    }
  }

  /** Seat people, dress them and give them something to do. */
  private crew(
    craft: Craft,
    node: THREE.Carrier,
    crowd: Crowd,
    random: () => number,
  ) {
    const [x, y, z] = this.d.baja.wheelAt,
      seats: Seat[] = this.d.made[craft.kind]?.seats ?? [
        {
          x: 0.525,
          y: 0.54,
          z: 0.64,
          pose: "helm",
          wheel: [x, y, z + 0.04, 0.15],
        },
        { x: -0.525, y: 0.54, z: 0.64, pose: "sit" }, // the two front seats
      ];
    const wet =
        craft instanceof Towed ||
        ["jetski", "paddleboard", "kayak", "pontoon", "ski"].includes(
          craft.kind,
        ),
      seed = random() * 50,
      put = (
        seat: Seat,
        wear: Look,
        act: Person["act"],
        more: Partial<Person> = {},
      ) => {
        const p = person(random, {
          on: node,
          x: seat.x,
          z: seat.z,
          yaw: seat.yaw ?? 0,
          wear: { barefoot: wet, ...wear },
          act,
          ...more,
        });
        crowd.add(p);
        return p;
      };
    const seated = (p: Person, y: number) => {
      p.y = y + 0.1 - 0.92 * p.size;
    };
    if (craft instanceof Rafted || craft instanceof Moored) {
      this.relax(craft, seats, seated, put, random);
      return;
    }
    seats.forEach((seat, i) => {
      const own = seed + i * 1.7;
      if (craft.kind === "skier") {
        this.ski(craft as Towed, seat, put);
        return;
      }
      if (craft instanceof Towed) {
        // Face down on the tube, holding the handles, legs kicking up over the bumps.
        put(
          { ...seat, z: seat.z + 0.72, y: seat.y },
          {
            vest: 1 + ((i + (craft.kind === "tube3" ? 0 : 2)) % 4),
            hat: HAT.none,
            bare: true,
            bottom: [0x20364f, 0xe4573d, 0x3b9c8f][i % 3],
          },
          (p, t) => {
            const kick = craft.flying
              ? 0.5
              : 0.12 + 0.1 * Math.sin(t * 5 + own);
            p.y =
              seat.y +
              0.06 +
              (craft.flying ? 0.14 : 0.025 * Math.abs(Math.sin(t * 6.1 + own)));
            p.pitch = -1.47 - (craft.flying ? 0.14 : 0);
            pose(
              p,
              0,
              0,
              0,
              -0.16,
              0,
              0,
              0,
              0.35 * Math.sin(t * 0.9 + own),
              -0.06 - kick * 0.4,
              kick,
              -0.06 - kick * 0.4,
              kick * 1.3,
            );
            for (const k of [-1, 1] as const)
              hold(p, k, seat.x + k * 0.2, seat.y + 0.15, -0.56);
            if (craft.cheer > 0.25 || (craft.flying && i === 0)) {
              p.joints[J.armL] = 2.9;
              p.joints[J.outL] = 0.9 + 0.3 * Math.sin(t * 11);
              p.joints[J.elbowL] = 0.2;
            }
          },
          { size: 0.86 + random() * 0.14 },
        );
        return;
      }
      if (seat.pose === "rail") {
        const racer = craft as Racer;
        put(
          seat,
          {
            vest: i % 3 === 0 ? VEST.none : VEST.blue,
            hat: i % 2 ? HAT.white : HAT.none,
            bottom: 0x2c2f36,
          },
          (me, t) => {
            const c = clamp(racer.crew, -1, 1),
              side = c < 0 ? -1 : 1,
              over = Math.abs(c);
            // Sit on the high side with feet in the cockpit; lean out as the boat heels.
            me.x = seat.x * c;
            me.yaw = (side * Math.PI) / 2;
            seated(me, seat.y + (1 - over) * 0.1);
            me.roll = 0;
            const lean =
              0.12 + Math.min(0.5, Math.abs(craft.roll) * 1.5) * over;
            me.joints.set([
              0.85,
              0.1,
              0.5,
              -lean,
              0.9,
              0.1,
              0.45,
              0.4 * Math.sin(t * 0.5 + own),
              1.45,
              0.95,
              1.4,
              0.95,
            ]);
          },
        );
        return;
      }
      if (
        craft.kind === "paddleboard" ||
        craft.kind === "kayak" ||
        craft.kind === "canoe"
      ) {
        const standing = craft.kind === "paddleboard",
          oar = craft.kind === "paddleboard" ? "board" : craft.kind,
          slot = this.d.copies.add(`oar-${oar}`),
          rate = standing ? 2.0 : oar === "canoe" ? 2.3 : 2.7,
          grip = new THREE.Vector3(),
          tip = new THREE.Vector3(),
          line = new THREE.Vector3(),
          rest = new THREE.Vector3(
            oar === "kayak" ? 1 : 0,
            oar === "kayak" ? 0 : -1,
            0,
          );
        put(
          seat,
          {
            vest: standing ? VEST.none : VEST.red + (i % 4),
            hat: HAT.straw,
            bare: standing && random() < 0.5,
          },
          (p, t) => {
            const phase = t * rate + own,
              s = Math.sin(phase),
              c = Math.cos(phase);
            if (oar === "kayak") {
              // Each blade goes in ahead of the paddler and is pulled back.
              p.y = seat.y + 0.1 - 0.92 * p.size;
              pose(p, 0, 0, 0, 0.1, 0, 0, 0, -0.12 * c, 1.52, 0.25, 1.48, 0.2);
              grip.set(0, seat.y + 0.43 * p.size, seat.z - 0.4);
              line.set(1, -0.42 * s, -0.55 * c).normalize();
              for (const k of [-1, 1] as const)
                hold(
                  p,
                  k,
                  grip.x + line.x * k * 0.34,
                  grip.y + line.y * k * 0.34,
                  grip.z + line.z * k * 0.34,
                );
            } else {
              // Paddle on one side for a while, then swing over to the other.
              const k = clamp(Math.sin(t * 0.33 + own * 2) * 9, -1, 1),
                over = 1 - Math.abs(k),
                high = standing
                  ? seat.y + 1.42 * p.size
                  : seat.y + 0.74 * p.size,
                wide = craft.beam / 2 + 0.16,
                reach = standing ? 0.62 : 0.5;
              if (standing) {
                p.y = seat.y;
                pose(
                  p,
                  0,
                  0,
                  0,
                  0.16 + 0.1 * c,
                  0,
                  0,
                  0,
                  0,
                  0.16,
                  0.26,
                  0.06,
                  0.24,
                );
              } else {
                p.y = seat.y + 0.1 - 0.92 * p.size;
                pose(
                  p,
                  0,
                  0,
                  0,
                  0.12 + 0.12 * c,
                  0,
                  0,
                  0,
                  0,
                  1.52,
                  0.35,
                  1.48,
                  0.3,
                );
              }
              grip.set(k * 0.12, high + over * 0.12, seat.z - 0.36 - 0.06 * c);
              tip.set(
                k * wide,
                (s > 0 ? -0.3 * Math.sqrt(s) : -0.24 * s) + over * 0.7,
                seat.z - 0.42 - reach * c,
              );
              line.copy(tip).sub(grip).normalize();
              const low = standing ? 0.78 : 0.5,
                near = k < 0 ? -1 : 1;
              hold(
                p,
                near as 1 | -1,
                grip.x + line.x * low,
                grip.y + line.y * low,
                grip.z + line.z * low,
              );
              hold(p, -near as 1 | -1, grip.x, grip.y, grip.z);
            }
            this.d.copies.move(
              slot,
              this.m
                .compose(grip, this.q.setFromUnitVectors(rest, line), this.one)
                .premultiply(node.matrixWorld),
            );
          },
        );
        return;
      }
      if (craft.kind === "mail" && seat.pose !== "stand" && random() < 0.16)
        return; // a few empty places
      const lively = random();
      put(
        seat,
        craft.kind === "jetski"
          ? { vest: VEST.red + (i % 2), bare: true }
          : craft.kind === "mail" && seat.pose === "stand"
            ? { top: 0xffffff, bottom: 0x20364f, hat: HAT.white }
            : craft.kind === "baja"
              ? {
                  skin: 0xdba981,
                  woman: false,
                  stripes: false,
                  ...[
                    { top: 0x2f6f9f, hat: HAT.white },
                    { top: 0xf2efe6, hat: HAT.navy },
                  ][i],
                  bottom: 0x2c3a52,
                }
              : { bare: craft.kind !== "mail" && random() < 0.35 },
        (p, t) => {
          if (seat.pose === "stand") {
            p.y = seat.y;
            stand(p, t, own);
            if (craft.kind === "mail") steer(p);
          } else {
            seated(p, seat.y);
            sit(p, craft.kind === "jetski" ? 1.9 : 1.35);
            if (craft.kind === "jetski")
              p.joints[J.outL] = p.joints[J.outR] = 0.2;
            p.joints[J.turn] = Math.sin(t * 0.37 + own * 2) * 0.8;
            if (seat.pose === "helm") {
              steer(p);
              p.joints[J.turn] *= 0.35;
              if (seat.wheel) {
                const [x, y, z, half] = seat.wheel;
                hold(p, -1, x - half, y, z);
                hold(p, 1, x + half, y, z);
              }
            }
          }
          if (
            (craft.cheer > 0.2 && (seat.pose !== "helm" || lively > 0.5)) ||
            (lively > 0.72 &&
              Math.sin(t * 0.21 + own * 4) > 0.93 &&
              seat.pose !== "helm")
          )
            wave(p, t + own, lively > 0.6);
        },
      );
    });
  }

  /** On one ski, one foot behind the other, leaning back against the rope and into every cut. */
  private ski(
    craft: Towed,
    seat: Seat,
    put: (
      seat: Seat,
      wear: Look,
      act: Person["act"],
      more?: Partial<Person>,
    ) => Person,
  ) {
    const { end } = this.ropes.find((r) => r.tube === craft)!;
    put(
      seat,
      {
        vest: VEST.orange,
        hat: HAT.none,
        bare: true,
        bottom: 0x20364f,
        barefoot: true,
      },
      (p, t) => {
        const deep = Math.abs(craft.cut),
          give = 0.05 * Math.sin(t * 7.3),
          knees = 0.95 + 0.3 * deep + give;
        p.pitch = 0.2 + 0.08 * deep;
        // As far down as the bent legs bring the feet up.
        p.y =
          seat.y -
          p.size *
            (0.92 -
              0.44 * Math.cos(knees * 0.72) -
              0.48 * Math.cos(knees * 0.28));
        pose(
          p,
          0,
          0,
          0,
          0.16 + 0.1 * deep,
          0,
          0,
          0,
          0,
          knees * 0.72,
          knees,
          knees * 0.45,
          knees * 1.12,
        );
        for (const k of [-1, 1] as const)
          hold(p, k, end.x + k * 0.1, end.y, end.z);
        if (craft.cheer > 0.25) {
          p.joints[J.armL] = 0.3;
          p.joints[J.outL] = 2.4;
          p.joints[J.elbowL] = 0.3;
        }
      },
    );
  }

  /** People on a boat at anchor: sitting around and talking, with a wave for the Baja when it comes by. */
  private relax(
    craft: Craft,
    seats: Seat[],
    seated: (p: Person, y: number) => void,
    put: (
      seat: Seat,
      wear: Look,
      act: Person["act"],
      more?: Partial<Person>,
    ) => Person,
    random: () => number,
  ) {
    const { baja } = this.d.fleet,
      afloat =
        craft instanceof Rafted ||
        (craft.kind !== "fishing" && craft.id !== "committee");
    let more: Seat[] = [];
    // Feet in the water at the stern, or a place to stand.
    if (afloat && craft.kind === "pontoon")
      more = [
        { x: -0.95, y: 0.63, z: 3.72, yaw: Math.PI, pose: "sit" },
        { x: 0.7, y: 0.63, z: -3.2, pose: "stand" },
      ];
    if (afloat && craft.kind === "ski")
      more = [
        { x: -0.6, y: 0.28, z: 3.98, yaw: Math.PI, pose: "sit" },
        { x: -0.2, y: 0.32, z: 0.2, pose: "stand" },
      ];
    if (afloat && craft.kind === "bowrider")
      more = [{ x: 0.25, y: 0.32, z: 0.9, yaw: 2.4, pose: "stand" }];
    [...seats, ...more].forEach((seat) => {
      if (afloat && seat.pose === "sit" && random() < 0.22) return;
      const own = random() * 60,
        talk = random(),
        drink = random() < 0.4,
        eager = random();
      put(
        seat,
        {
          bare: afloat && random() < 0.55,
          barefoot: true,
          hat: random() < 0.35 ? 1 + Math.floor(random() * 3) : HAT.none,
        },
        (p, t) => {
          const by = Math.hypot(baja.x - craft.x, baja.z - craft.z);
          if (seat.pose === "stand") {
            p.y = seat.y;
            stand(p, t, own);
            p.yaw = (seat.yaw ?? 0) + 0.7 * Math.sin(t * 0.09 + own);
          } else {
            seated(p, seat.y);
            sit(
              p,
              seat.z > 3.6 ? 1.15 + 0.22 * Math.sin(t * 1.5 + own) : 1.35,
              0.2,
            );
          }
          p.joints[J.turn] =
            0.75 * Math.sin(t * 0.24 + own) + 0.2 * Math.sin(t * 0.9 + own * 2);
          if (talk > 0.5 && Math.sin(t * 0.35 + own) > 0.1) {
            p.joints[J.armL] = 0.75 + 0.25 * Math.sin(t * 2.3 + own);
            p.joints[J.elbowL] = 1.1 + 0.4 * Math.sin(t * 1.7 + own);
          }
          if (drink) {
            const k = clamp(Math.sin(t * 0.27 + own) * 5 - 3.9);
            p.joints[J.armR] = lerp(p.joints[J.armR], 1.15, k);
            p.joints[J.elbowR] = lerp(p.joints[J.elbowR], 1.95, k);
          }
          if (afloat && ((by < 105 && eager > 0.35) || craft.cheer > 0.2))
            wave(p, t + own, eager > 0.75);
        },
      );
    });
  }

  /** What boats leave behind them: wakes, and spray where the camera is close enough to see it. */
  trail(t: number, dt: number, eye: THREE.Vector3) {
    if (dt > 0)
      for (const f of this.afloat) {
        const c = f.craft;
        if (f.wake !== null) {
          const back =
              c.length * (c.kind === "mail" ? 0.46 : sails(c) ? 0.42 : 0.36),
            k = sails(c)
              ? clamp(c.speed / 6) * 0.75
              : c instanceof Towed
                ? c.flying
                  ? 0.05
                  : clamp(c.speed / 8) * 0.8
                : clamp((c.speed - 0.6) / (c.kind === "mail" ? 6.5 : 6));
          this.d.wakes.move(
            f.wake,
            c.x - c.fx * back,
            c.z - c.fz * back,
            c.fx,
            c.fz,
            k,
            t,
          );
        }
        // Drops live for about a second, so those of the head start are gone when the film begins.
        if (t > -1)
          this.throwSpray(
            f,
            dt,
            this.d.spray,
            (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2,
          );
      }
  }

  /** Put every boat and all that belongs to it where it is now. Sails that are not in `view`, nor close to it, stay as they were. */
  update(t: number, dt: number, eye: THREE.Vector3, view: View) {
    const { copies, cloth, wind, foam, fleet, baja } = this.d,
      { m, q, e, a, one } = this;
    for (const { craft: c, node, slot, foam: white } of this.afloat) {
      if (!c.moved) continue;
      node.matrixWorld.compose(
        a.set(c.x, c.y, c.z),
        q.setFromEuler(e.set(c.pitch, c.yaw, c.roll, "YXZ")),
        one,
      );
      if (slot !== null) copies.move(slot, node.matrixWorld);
      if (white !== null)
        foam.move(
          white,
          c.x,
          c.z,
          c.fx,
          c.fz,
          c instanceof Towed && c.flying
            ? 0
            : clamp(
                (c.speed - 0.8) / (c.kind === "mail" ? 8 : sails(c) ? 9 : 7),
              ),
        );
    }
    // The Baja, from the photo-based model. Its simple copy has no parts that turn, so they only show close up.
    const { matrixWorld: at } = this.nodes.get("baja")!,
      close = copies.shown(this.baja.hull) === DETAIL.near;
    for (const name of ["baja-propeller", "baja-wheel"])
      copies.show(name, close ? ON.screen : 0);
    copies.move(this.baja.hull, at);
    this.spin = (this.spin + (fleet.baja.speed * 4 + 3) * dt) % (2 * Math.PI);
    copies.move(
      this.baja.propeller,
      m
        .compose(
          a.set(...baja.propellerAt),
          q.setFromAxisAngle(this.e3, this.spin),
          one,
        )
        .premultiply(at),
    );
    copies.move(
      this.baja.wheel,
      m
        .compose(
          a.set(...baja.wheelAt),
          q.setFromAxisAngle(
            this.b.set(...baja.axis),
            clamp(fleet.baja.turn * -3, -1.4, 1.4),
          ),
          one,
        )
        .premultiply(at),
    );
    copies.move(
      this.board,
      m
        .compose(
          a.set(0, 3.62, 5.42 - 11.43 - 0.02),
          q.setFromEuler(e.set(-0.18, Math.PI, 0, "XYZ")),
          one,
        )
        .premultiply(this.nodes.get("mail")!.matrixWorld),
    );
    copies.show(
      "board",
      eye.distanceTo(a.set(fleet.mail.x, 0, fleet.mail.z)) < 260
        ? ON.screen
        : 0,
    );

    for (const s of this.sails) {
      const { x, z, moved } = s.craft,
        seen = view.sees(x, 0, z, 40); // with its shadow, and the way the lake mirrors it
      if (seen && (moved || !s.seen)) this.trim(s, t, wind.at(x, z), cloth);
      else if (s.seen && !seen) {
        copies.hide(s.boom);
        for (const p of [s.main, s.jib, s.kite]) if (p) cloth.hide(p);
      }
      s.seen = seen;
    }
    for (const r of this.ropes) this.tow(r, eye, cloth);
    for (const { craft } of this.afloat) craft.moved = false;
  }

  private throwSpray(f: Afloat, dt: number, spray: Spray, far: number) {
    const c = f.craft;
    if (far > 260 ** 2 || dt <= 0) return;
    if (c instanceof Towed && c.kind === "skier") {
      this.fan(f, c, dt, spray);
      return;
    }
    const rate =
      c instanceof Towed
        ? c.flying
          ? 0
          : 45
        : ({
            baja: 330,
            ski: 150,
            bowrider: 130,
            jetski: 130,
            mail: 22,
            woodie: 55,
            A: 26,
            E: 20,
          }[c.kind as string] ?? 0);
    if (!rate) return;
    f.owed = Math.min(
      12,
      f.owed + rate * clamp((c.speed - (c.kind === "mail" ? 2 : 3.5)) / 8) * dt,
    );
    while (f.owed >= 1) {
      f.owed--;
      const stern = Math.random() < 0.4,
        side = Math.random() < 0.5 ? -1 : 1,
        v = c.speed,
        vx = c.fx * v,
        vz = c.fz * v;
      const along =
          c instanceof Towed
            ? 0.8 - Math.random() * 1.4
            : stern
              ? -c.length * 0.46
              : c.length *
                (c.kind === "mail" ? 0.44 : 0.14 - Math.random() * 0.36),
        across = stern
          ? (Math.random() - 0.5) * c.beam * 0.6
          : side * c.beam * (c.kind === "mail" ? 0.2 : 0.54);
      const kick =
        (stern ? 0.5 : 1.2 + Math.random() * 2) * side * Math.min(1.2, v / 13);
      spray.throw(
        c.x + c.fx * along - c.fz * across,
        0.12,
        c.z + c.fz * along + c.fx * across,
        vx * (stern ? 0.35 : 0.55) - c.fz * kick,
        (0.6 + Math.random() * (stern ? 2.1 : 1.6)) * Math.min(1.2, v / 13),
        vz * (stern ? 0.35 : 0.55) + c.fx * kick,
        (stern ? 1 : 0.75) * (0.7 + 0.3 * Math.random()),
        (stern ? 0.62 : 0.34) * (0.6 + 0.8 * Math.random()),
      );
    }
  }

  /** A ski that cuts across throws a sheet of water to the outside of its turn. */
  private fan(f: Afloat, c: Towed, dt: number, spray: Spray) {
    const hard = Math.abs(c.cut),
      out = c.cut > 0 ? -1 : 1;
    f.owed = Math.min(14, f.owed + (25 + 330 * hard ** 2) * dt);
    while (f.owed >= 1) {
      f.owed--;
      const along = 0.5 - Math.random() * 1.2,
        kick = out * (0.6 + 3.6 * hard * (0.4 + 0.6 * Math.random())),
        go = 0.35 + 0.25 * Math.random();
      spray.throw(
        c.x + c.fx * along - c.fz * out * 0.1,
        0.1,
        c.z + c.fz * along + c.fx * out * 0.1,
        c.fx * c.speed * go - c.fz * kick,
        0.8 + 2.6 * hard * Math.random(),
        c.fz * c.speed * go + c.fx * kick,
        0.6 + 0.4 * Math.random(),
        0.22 + 0.4 * Math.random() * (0.4 + hard),
      );
    }
  }

  /** Shape one boat's sails for its course and the wind over it right now. */
  private trim(s: Sails, t: number, puff: number, cloth: Cloth) {
    const { craft, node, rig } = s,
      e = node.matrixWorld.elements,
      boom = craft.boom,
      lee = boom >= 0 ? 1 : -1,
      { shake } = craft;
    const put = (
      p: Patch,
      r: number,
      c: number,
      x: number,
      y: number,
      z: number,
    ) =>
      cloth.set(
        p,
        r,
        c,
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      );
    const { free, rake } = rig,
      { length } = craft,
      base = free + rig.boom,
      head = rig.mast * 0.985;
    // Mainsail: straight along the mast, bellied and twisted off toward the top.
    for (let r = 0; r < s.main.rows; r++) {
      const h = r / (s.main.rows - 1),
        y = lerp(base, head, h),
        mz = rig.z + y * rake + 0.05,
        chord =
          rig.foot * (1 - h) +
          rig.roach * rig.foot * 2.4 * h * (1 - h) +
          rig.foot * 0.05,
        a = boom + lee * h * (0.13 + 0.1 * puff + Math.abs(boom) * 0.12),
        sx = Math.sin(a),
        cz = Math.cos(a);
      for (let c = 0; c < s.main.cols; c++) {
        const u = c / (s.main.cols - 1),
          belly =
            chord *
              (0.1 * (1 - shake)) *
              Math.sin(Math.PI * u ** 0.75) *
              (0.75 + 0.5 * h) +
            (0.012 + shake * 0.09) *
              chord *
              Math.sin(t * (9 + shake * 6) - u * 6 + h * 3) *
              u;
        put(
          s.main,
          r,
          c,
          sx * chord * u + lee * cz * belly,
          y - 0.02 * u,
          mz + cz * chord * u - Math.abs(sx) * belly,
        );
      }
    }
    // Boom
    const foot = rig.foot * 1.04,
      ex = Math.sin(boom) * foot,
      ez = rig.z + base * rake + Math.cos(boom) * foot;
    this.a
      .set(0, base - 0.06, rig.z + base * rake)
      .applyMatrix4(node.matrixWorld);
    this.b.set(ex, base - 0.06, ez).applyMatrix4(node.matrixWorld);
    const long = this.a.distanceTo(this.b),
      thick = length * 0.0055;
    this.q.setFromUnitVectors(this.e3, this.b.clone().sub(this.a).normalize());
    this.d.copies.move(
      s.boom,
      this.m.compose(
        this.a.add(this.b).multiplyScalar(0.5),
        this.q,
        this.b.set(thick, thick, long),
      ),
      true,
    );
    const k = craft.kite;
    if (s.jib) {
      const stow = clamp(1 - k * 1.35),
        hound = rig.mast * rig.jibHigh,
        z0 = rig.z - rig.jib;
      if (stow < 0.08) cloth.hide(s.jib);
      else
        for (let r = 0; r < s.jib.rows; r++) {
          const h = r / (s.jib.rows - 1),
            y = lerp(free + 0.25, hound * 0.95, h),
            lz = lerp(z0, rig.z + hound * rake, (y - free) / (hound - free)),
            chord = rig.jib * 1.02 * (1 - h) * stow + 0.05,
            a = boom * 0.72 + lee * (0.16 + h * 0.2);
          for (let c = 0; c < s.jib.cols; c++) {
            const u = c / (s.jib.cols - 1),
              belly =
                chord * 0.12 * Math.sin(Math.PI * u) +
                shake * 0.12 * chord * u * Math.sin(t * 14 - u * 5 + h * 4);
            put(
              s.jib,
              r,
              c,
              Math.sin(a) * chord * u + lee * Math.cos(a) * belly,
              y + 0.12 * u * (1 - h),
              lz + Math.cos(a) * chord * u - Math.abs(Math.sin(a)) * belly,
            );
          }
        }
    }
    if (s.kite) {
      if (k < 0.02) cloth.hide(s.kite);
      else {
        // Asymmetric spinnaker: tacked to the bowsprit, sheeted aft, filled away from the wind.
        const top = lerp(free + 1, rig.mast * rig.kite, Math.min(1, k * 1.15)),
          bow = -length / 2 - rig.bowsprit,
          full = clamp((k - 0.25) / 0.6),
          clewX = lee * length * 0.38 * (0.3 + 0.7 * full),
          clewZ = rig.z + length * 0.2,
          topZ = rig.z + top * rake - 0.25;
        for (let r = 0; r < s.kite.rows; r++) {
          const v = r / (s.kite.rows - 1),
            ease = 1 - (1 - v) ** 1.6;
          for (let c = 0; c < s.kite.cols; c++) {
            const u = c / (s.kite.cols - 1),
              lx = lee * 0.6 * Math.sin(Math.PI * v) * full,
              lz = lerp(bow, topZ, v) - Math.sin(Math.PI * v) * 0.75 * full,
              rx =
                lerp(clewX, 0, v ** 1.5) +
                lee * Math.sin(Math.PI * v) * length * 0.16 * full,
              rz = lerp(clewZ, topZ, v ** 1.4);
            const y = lerp(free + 0.35 + 0.95 * u, top, ease),
              deep =
                length *
                  0.3 *
                  full *
                  Math.sin(Math.PI * u) *
                  Math.sin(Math.PI * (0.1 + 0.9 * v) ** 0.72) *
                  (1 + 0.12 * puff) +
                0.05 * Math.sin(t * 7 + u * 9 + v * 4) * Math.sin(Math.PI * u);
            put(
              s.kite,
              r,
              c,
              lerp(lx, rx, u) + lee * deep * 0.72,
              y,
              lerp(lz, rz, u) - deep * 0.72,
            );
          }
        }
      }
    }
  }
  private readonly e2 = new THREE.Vector3(0, 1, 0);
  private readonly e3 = new THREE.Vector3(0, 0, 1);

  /** The tow rope sags a little and is never thinner than about a pixel. */
  private tow(r: Rope, eye: THREE.Vector3, cloth: Cloth) {
    const { tube, end } = r,
      { boat } = tube,
      ski = boat.kind === "ski",
      from = this.a
        .set(0, ski ? 2.32 : 1.0, ski ? 0.5 : 3.0)
        .applyMatrix4(r.boat.matrixWorld);
    if (r.bar !== null) {
      // A skier's arms point at the boat, wherever that is.
      const dx = from.x - tube.x,
        dz = from.z - tube.z,
        far = Math.hypot(dx, dz) || 1,
        ahead = (dx * tube.fx + dz * tube.fz) / far,
        right = (dz * tube.fx - dx * tube.fz) / far,
        lean = tube.roll;
      end.set(
        0.5 * right * Math.cos(lean),
        1.04 - 0.5 * right * Math.sin(lean),
        0.16 - 0.5 * ahead,
      );
      this.d.copies.move(
        r.bar,
        this.m
          .compose(
            end,
            this.q.setFromAxisAngle(this.e2, Math.PI / 2 - right * 0.8),
            this.b.set(0.028, 0.028, 0.34),
          )
          .premultiply(r.node.matrixWorld),
        true,
      );
    }
    const to = this.b.copy(end).applyMatrix4(r.node.matrixWorld),
      n = r.patch.cols;
    const w = Math.max(0.018, eye.distanceTo(to) * 0.00042),
      sag = clamp(1 - from.distanceTo(to) / (tube.rope + 1)) * 2 + 0.18;
    for (let c = 0; c < n; c++) {
      const u = c / (n - 1),
        x = lerp(from.x, to.x, u),
        y = lerp(from.y, to.y, u) - Math.sin(Math.PI * u) * sag,
        z = lerp(from.z, to.z, u);
      cloth.set(r.patch, 0, c, x, y - w, z);
      cloth.set(r.patch, 1, c, x, y + w, z);
    }
  }
}
