/** The mail jumper: off the bow door, up the pier to the box, and back aboard at the stern while the boat keeps moving. */
import type { Copies } from "./copies";
import { clamp, lerp, smooth } from "./kit";
import { Matrix4, Quaternion, Vector3, type Carrier } from "./math";
import {
  J,
  person,
  pose,
  stand,
  stride,
  wave,
  type Crowd,
  type Person,
} from "./people";
import { CABIN, DECK, type MailStop } from "./places";
import type { Fleet, Lapper } from "./traffic";

/** Places on the boat: the height of the step and how far to starboard it is, then the front door and the stern (z, ahead is negative). */
const STEP = 1.41,
  RAIL = 2.76,
  DOOR = -2.83,
  STERN = 8.4,
  /** And where nobody outside sees the jumper: how far from the middle, and the floor of the room at the stern. */
  INSIDE = 1.5,
  BACK = 1.3;
/** How far the boat travels while the jumper is ashore, in metres. */
const TRIP = STERN - DOOR + 0.2;

export class MailJumper {
  /** The pier being served now, or null. */
  stop: MailStop | null = null;
  private left = 0;
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly letters: number;

  constructor(
    private readonly boat: Lapper,
    private readonly stops: Fleet["stops"],
    private readonly node: Carrier,
    crowd: Crowd,
    private readonly copies: Copies,
    random: () => number,
  ) {
    this.letters = copies.add("letters");
    crowd.add(
      person(random, {
        size: 1,
        always: true,
        wear: { top: 0xffffff, bottom: 0x20364f, hat: 0, vest: 0 },
        act: (p, t) => this.act(p, t),
      }),
    );
  }

  private place(p: Person, x: number, y: number, z: number, yaw: number) {
    p.x = x;
    p.y = y;
    p.z = z;
    p.yaw = yaw;
  }

  private act(p: Person, t: number) {
    const { boat, node, a, b } = this;
    p.hidden = false;
    p.pitch = p.roll = 0;
    // The boat has turned up elsewhere on the lake.
    if (Math.abs(boat.s - this.left) > 4 * TRIP) this.stop = null;
    if (!this.stop) {
      // Metres until the front door is beside the next pier that gets mail.
      const n = boat.route.length;
      let next: MailStop | null = null,
        away = Infinity;
      for (const stop of this.stops) {
        const d = ((((stop.s + DOOR - boat.s + 0.6) % n) + n) % n) - 0.6;
        if (d < away) {
          away = d;
          next = stop;
        }
      }
      this.copies.hide(this.letters);
      if (away < 0.15 && boat.speed < 4.4) {
        this.stop = next;
        this.left = boat.s;
      } else {
        // Out through the door on the way to the next pier.
        const out = smooth(36, 32, away),
          ready = out > 0.5,
          at = a
            .set(lerp(INSIDE, RAIL, out), lerp(CABIN, STEP, out), DOOR)
            .applyMatrix4(node.matrixWorld);
        this.place(p, at.x, at.y, at.z, boat.yaw - lerp(0.5, 1.2, out));
        stand(p, t, 1);
        if (ready) {
          p.joints[J.kneeL] = 0.35;
          p.joints[J.hipL] = 0.3;
          p.joints[J.hipR] = 0.25;
          p.joints[J.kneeR] = 0.4;
          p.joints[J.lean] = 0.18;
        } else if (boat.cheer > 0.15 || Math.sin(t * 0.4) > 0.8) wave(p, t);
        return;
      }
    }
    const {
        edge: [sx, sz],
        out: [ox, oz],
        box: [bx, bz],
      } = this.stop!,
      u = clamp((boat.s - this.left) / TRIP),
      ex = sx - ox * 0.45,
      ez = sz - oz * 0.45,
      far = Math.hypot(bx - ex, bz - ez),
      hx = lerp(ex, bx, 1 - 0.55 / far),
      hz = lerp(ez, bz, 1 - 0.55 / far),
      step = (k: number) => (k * (far - 0.55) * Math.PI) / 1.5;
    const toBox = Math.atan2(ex - bx, ez - bz);
    const hop = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      k: number,
      high: number,
    ) => {
      this.place(
        p,
        lerp(x0, x1, k),
        lerp(y0, y1, k) + 4 * high * k * (1 - k),
        lerp(z0, z1, k),
        Math.atan2(-(x1 - x0), -(z1 - z0)),
      );
      pose(
        p,
        0.9,
        0.7,
        0.5,
        0.25,
        0.5,
        1.0,
        0.5,
        0,
        0.95 - 0.4 * k,
        0.7,
        -0.35 + 0.6 * k,
        0.9,
      );
    };
    if (u < 0.1) {
      const s = a.set(RAIL, STEP, DOOR).applyMatrix4(node.matrixWorld);
      hop(s.x, s.y, s.z, ex, DECK, ez, u / 0.1, 0.35);
    } else if (u < 0.41) {
      const k = (u - 0.1) / 0.31;
      this.place(
        p,
        lerp(ex, hx, k),
        DECK + 0.04 * Math.abs(Math.sin(step(k))),
        lerp(ez, hz, k),
        toBox,
      );
      stride(p, step(k), 0.7);
    } else if (u < 0.55) {
      const k = (u - 0.41) / 0.14;
      this.place(p, hx, DECK, hz, toBox);
      stand(p, t, 1);
      p.joints[J.armR] = 1.35 * Math.sin(Math.PI * smooth(0, 1, k));
      p.joints[J.elbowR] = 0.2;
      p.joints[J.lean] = 0.22 * Math.sin(Math.PI * k);
    } else if (u < 0.9) {
      const k = (u - 0.55) / 0.35;
      this.place(
        p,
        lerp(hx, ex, k),
        DECK + 0.04 * Math.abs(Math.sin(step(k))),
        lerp(hz, ez, k),
        toBox + Math.PI,
      );
      stride(p, step(k) + 1, 0.75);
    } else if (u < 1) {
      const s = a.set(RAIL, STEP, STERN).applyMatrix4(node.matrixWorld);
      hop(ex, DECK, ez, s.x, s.y, s.z, (u - 0.9) / 0.1, 0.42);
    } else {
      const after = boat.s - this.left - TRIP,
        back = smooth(9, 12, after),
        s = a
          .set(lerp(RAIL - 0.12, INSIDE, back), lerp(STEP, BACK, back), STERN)
          .applyMatrix4(node.matrixWorld);
      this.place(p, s.x, s.y, s.z, boat.yaw - 1.4);
      stand(p, t, 1);
      if (after < 9) wave(p, t, after < 4);
      else if (after > 14) this.stop = null;
    }
    // Letters in hand on the way out, and a few to take back.
    if (u < 1 && (u < 0.44 || u > 0.52))
      this.copies.move(
        this.letters,
        this.m.compose(
          a.set(
            p.x - Math.sin(p.yaw) * 0.28 + Math.cos(p.yaw) * 0.3,
            p.y + 1.02,
            p.z - Math.cos(p.yaw) * 0.28 - Math.sin(p.yaw) * 0.3,
          ),
          this.q.setFromAxisAngle(b.set(0, 1, 0), p.yaw + 0.4),
          b.set(1, 1, 1),
        ),
      );
    else this.copies.hide(this.letters);
  }
}
