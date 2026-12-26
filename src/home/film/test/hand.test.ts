/** Moves the picture as a finger on a phone would, and checks that it follows, that the film does not pull against it, and that nothing jumps. FILM=all follows more visits, and SHOW=1 prints the numbers. */
import { expect, test } from "vitest";
import { Director } from "../scene/director";
import { Vector3 } from "../scene/math";
import { sights } from "../scene/subjects";
import { visit, visits } from "./world";

const DEG = 180 / Math.PI,
  FPS = 60,
  WIDTH = 390,
  HEIGHT = 780,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Plays a visit on an upright phone. `finger` says how far the finger has moved since the last frame, or null when it is not there. */
function play(
  seed: number,
  seconds: number,
  finger: (t: number) => readonly [dx: number, dy: number] | null,
  each: (d: Director, t: number, side: number) => void,
) {
  const { opening, fleet, waters, tend } = visit(seed, undefined, true),
    { baja } = fleet,
    d = new Director(
      baja,
      sights(fleet),
      (x, z, soon) => fleet.over(x, z, soon),
      (x, z) => waters.room(x, z),
      (x, z, turn) => waters.reach(x, z, turn),
      opening,
      seed,
    );
  d.resize(WIDTH, HEIGHT);
  for (let i = 0; i < seconds * FPS; i++) {
    const t = i / FPS,
      by = finger(t);
    fleet.step(t, 1 / FPS, () => 0);
    tend(t, d);
    d.hold(Boolean(by));
    if (by && (by[0] || by[1])) d.drag(by[0], by[1], HEIGHT);
    d.update(t, 1 / FPS);
    each(
      d,
      t,
      Math.atan2(d.camera.position.x - baja.x, d.camera.position.z - baja.z),
    );
  }
}
/** A swipe over `width` pixels from `from` to `to` seconds that starts and stops gently, and then rests until `until`. */
const swipe = (
  width: number,
  from: number,
  to: number,
  until = to,
  down = 0,
) => {
  const at = (t: number) => {
    const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
    return u * u * (3 - 2 * u);
  };
  return (t: number) =>
    t < from || t > until
      ? null
      : ([
          (at(t) - at(t - 1 / FPS)) * width,
          (at(t) - at(t - 1 / FPS)) * down,
        ] as const);
};

test("the boat turns with the finger, and stays put while it is held", () => {
  for (let seed = 1; seed <= visits(6, 2); seed++) {
    let start = 0,
      end = 0,
      later = 0;
    play(seed, 62, swipe(195, 30, 31, 60), (d, t, side) => {
      if (t < 30.02) start = side;
      if (t < 31.3) end = side;
      if (t < 59.9) later = side;
      if (t > 31 && t < 60) expect(d.kind).toBe("hold");
    });
    const turned = wrap(end - start) * DEG;
    if (process.env.SHOW)
      console.log(
        `seed ${seed}: turned ${turned.toFixed(0)}°, then ${(wrap(later - end) * DEG).toFixed(1)}° in 29 s`,
      );
    // Half the width of the phone is 80°. To the right, the camera goes left. The film was moving too, and comes to rest over its first half second.
    expect(turned).toBeLessThan(-68);
    expect(turned).toBeGreaterThan(-92);
    expect(Math.abs(wrap(later - end)) * DEG).toBeLessThan(2.5);
  }
});

test("a flick glides on and comes to rest, and a finger that rests first does not", () => {
  const after = (rest: number) => {
    let let_go = 0,
      end = 0;
    const finger = (t: number) =>
      t >= 30 && t < 30.2
        ? ([12, 0] as const)
        : t >= 30.2 && t < 30.2 + rest
          ? ([0, 0] as const)
          : null;
    play(3, 34, finger, (_, t, side) => {
      if (t < 30.25 + rest) let_go = side;
      end = side;
    });
    return wrap(end - let_go) * DEG;
  };
  expect(after(0)).toBeLessThan(-25);
  expect(after(0)).toBeGreaterThan(-110);
  expect(Math.abs(after(0.4))).toBeLessThan(5);
});

test("up and down go no farther than the camera can, so turning back answers at once", () => {
  let low = 0,
    back = 0;
  play(
    2,
    36,
    (t) =>
      t < 30
        ? null
        : t < 33
          ? [0, -20]
          : t < 33.5
            ? [0, 0]
            : t < 34
              ? [0, 10]
              : [0, 0],
    (d, t) => {
      const h = d.camera.position.y / d.distance;
      if (t < 33.4) low = h;
      back = h;
    },
  );
  expect(back - low).toBeGreaterThan(0.4);
});

test("from high above the shore the view follows the finger", () => {
  let plain = 0,
    moved = 0,
    fov = 0;
  play(
    1,
    2,
    () => null,
    (d) => {
      plain = d.camera.yaw;
      fov = d.camera.fov;
    },
  );
  play(1, 2, swipe(100, 0.5, 1.2, 3), (d) => {
    moved = d.camera.yaw;
  });
  expect(wrap(moved - plain) * DEG).toBeCloseTo((fov * 100) / HEIGHT, 0);
});

test("the film goes on by itself afterward, from where the camera was left, without a jolt", () => {
  let push = 0,
    whip = 0,
    when = "";
  for (let seed = 1; seed <= visits(12, 2); seed++)
    for (const [from, width] of [
      [4, 300],
      [9, -300],
      [22, 340],
      [37, -200],
      [52, 340],
    ] as const) {
      const p = new Vector3(),
        v = new Vector3(),
        a = new Vector3(),
        lastP = new Vector3(),
        lastV = new Vector3();
      let yaw = 0,
        resumed = 0;
      play(
        seed,
        from + 32,
        swipe(width, from, from + 0.8, from + 1.2, 150),
        (d, t) => {
          p.copy(d.camera.position);
          v.copy(p).sub(lastP).multiplyScalar(FPS);
          a.copy(v).sub(lastV).multiplyScalar(FPS);
          const rate = Math.abs(wrap(d.camera.yaw - yaw)) * FPS * DEG;
          // How the speed changes counts for the distance from the boat: that is how it looks. Once the finger has gone and the glide is over. The dive from the shore is fast, so leave it out.
          if (t > from + 3 && t > 14) {
            if (a.length() / d.distance > push) {
              push = a.length() / d.distance;
              when = `${seed} at ${t.toFixed(1)} after ${from}, ${d.kind}`;
            }
            whip = Math.max(whip, rate);
            if (!resumed && d.kind !== "hold") resumed = t;
          }
          lastP.copy(p);
          lastV.copy(v);
          yaw = d.camera.yaw;
        },
      );
      if (from > 20) {
        expect(resumed).toBeGreaterThan(from + 8);
        expect(resumed).toBeLessThan(from + 11.5);
      }
    }
  if (process.env.SHOW)
    console.log("push", push.toFixed(2), when, "turning", whip.toFixed(0));
  expect(push).toBeLessThan(1.4);
  expect(whip).toBeLessThan(30);
}, 180_000);

test("a drag and a pinch reach their requested positions on the very next picture", () => {
  for (const fps of [60, 120]) {
    const { opening, fleet, waters } = visit(1, undefined, true);
    const d = new Director(
      fleet.baja,
      sights(fleet),
      (x, z, soon) => fleet.over(x, z, soon),
      (x, z) => waters.room(x, z),
      (x, z, turn) => waters.reach(x, z, turn),
      opening,
      1,
    );
    d.resize(WIDTH, HEIGHT);
    d.update(0, 1 / fps, true);
    const { yaw, fov } = d.camera;
    d.hold(true);
    d.drag(30, 0, HEIGHT);
    d.update(0, 1 / fps);
    expect(wrap(d.camera.yaw - yaw) * DEG).toBeCloseTo((fov * 30) / HEIGHT, 3);
    d.zoom(0.8);
    d.update(0, 1 / fps);
    expect(d.camera.fov).toBeCloseTo(fov * 0.8, 3);
  }
});
