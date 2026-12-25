/** Follows the Baja for minutes at a time without drawing, and checks that the camera moves smoothly and keeps the boat in the picture. FILM=all follows all the visits, and SHOW=1 prints the numbers. */
import { expect, test } from "vitest";
import { Director } from "../scene/director";
import { Vector3 } from "../scene/math";
import { BEGINNINGS, SHAPES, SKY, openingHeight } from "../openings";
import { sights } from "../scene/subjects";
import { TALL, type Fleet } from "../scene/traffic";
import { visit, visits } from "./world";

/** Seconds until the camera has come down from the opening to the boat, if nobody holds it up there. */
const DOWN = 13;
const DEG = 180 / Math.PI,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  corner = new Vector3();

function film(
  seed: number,
  seconds: number,
  /** `leapt` says that this picture shows another place than the one before. */
  each: (d: Director, t: number, fleet: Fleet, leapt: boolean) => void,
  fps = 60,
  width = 1600,
  height = 900,
  first?: number,
) {
  const { opening, fleet, waters, tend } = visit(
      seed,
      first,
      width / height <= SHAPES.tall.until,
    ),
    { baja } = fleet;
  const d = new Director(
    baja,
    sights(fleet),
    (x, z, soon) => fleet.over(x, z, soon),
    (x, z) => waters.room(x, z),
    (x, z, turn) => waters.reach(x, z, turn),
    opening,
    seed,
  );
  d.resize(width, height);
  let leapt = false;
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps;
    fleet.step(t, 1 / fps, () => 0);
    tend(t, d);
    d.update(t, 1 / fps);
    each(d, t, fleet, leapt);
    leapt = d.leap(t);
  }
}

/** How far the corner of the hull nearest an edge is from the middle of the picture; more than 1 is outside it. */
function reach({ camera }: Director, { x, z, fx, fz }: Fleet["baja"]) {
  let most = 0;
  for (const a of [-3.6, 3.6])
    for (const b of [-1.25, 1.25])
      for (const y of [0.1, 1.3]) {
        camera.see(corner.set(x + fx * a - fz * b, y, z + fz * a + fx * b));
        most = Math.max(most, Math.abs(corner.x), Math.abs(corner.y));
      }
  return most;
}

test("the camera never jumps, whips around, hits anything or loses the boat", () => {
  const kinds = new Map<string, number>();
  let south = 0,
    frames = 0;
  for (let seed = 1; seed <= visits(BEGINNINGS, 3); seed++) {
    const p = new Vector3(),
      v = new Vector3(),
      a = new Vector3(),
      lastP = new Vector3(),
      lastV = new Vector3(),
      at = new Vector3(),
      worst = {
        dive: 0,
        push: 0,
        rate: 0,
        change: 0,
        x: 0,
        y: 0,
        first: 0,
        low: 9,
        near: 99,
        when: "",
      },
      shots: string[] = [];
    let lastYaw = 0,
      lastRate = 0,
      rounds = 0,
      last = "",
      by = "";
    film(seed, 200, (d, t, fleet) => {
      const i = Math.round(t * 60),
        yaw = d.camera.yaw;
      p.copy(d.camera.position);
      v.copy(p).sub(lastP).multiplyScalar(60);
      a.copy(v).sub(lastV).multiplyScalar(60);
      const rate = wrap(yaw - lastYaw) * 60 * DEG,
        change = (rate - lastRate) * 60;
      // The dive covers hundreds of metres, so what counts there is how the speed changes for its distance from the boat.
      if (i > 2 && t < DOWN)
        worst.dive = Math.max(worst.dive, a.length() / d.distance);
      if (i > 2) {
        if (t >= DOWN && a.length() > worst.push) {
          worst.push = a.length();
          worst.when = `${d.kind} ${t.toFixed(1)}`;
        }
        worst.rate = Math.max(worst.rate, Math.abs(rate));
        worst.change = Math.max(worst.change, Math.abs(change));
      }
      lastP.copy(p);
      lastV.copy(v);
      lastYaw = yaw;
      lastRate = rate;
      worst.low = Math.min(worst.low, p.y);
      d.camera.see(at.set(d.focus.x, 0.9, d.focus.z));
      if (t < DOWN) {
        worst.first = Math.max(worst.first, Math.abs(at.x), Math.abs(at.y));
      } else {
        worst.x = Math.max(worst.x, Math.abs(at.x));
        worst.y = Math.max(worst.y, Math.abs(at.y));
      }
      if (i % 3 === 0)
        for (const c of fleet.all)
          if (c !== fleet.baja && p.y < (TALL[c.kind] ?? 2) + 0.7) {
            const dx = p.x - c.x,
              dz = p.z - c.z,
              u = Math.max(
                -c.length / 2,
                Math.min(c.length / 2, dx * c.fx + dz * c.fz),
              ),
              near = Math.hypot(dx - c.fx * u, dz - c.fz * u) - c.beam / 2;
            if (near < worst.near) {
              worst.near = near;
              by = `${c.id} at ${t.toFixed(0)}`;
            }
          }
      kinds.set(d.kind, (kinds.get(d.kind) ?? 0) + 1);
      if (d.kind !== last) {
        if (d.kind === "around") rounds++;
        last = d.kind;
        shots.push(`${d.kind} ${t.toFixed(0)}`);
      }
      frames++;
      if (Math.cos(yaw - Math.PI) > 0.5) south++;
    });
    if (process.env.SHOW)
      console.log(
        seed,
        Object.entries(worst)
          .map(([k, n]) => `${k} ${typeof n === "number" ? n.toFixed(2) : n}`)
          .join("  "),
        by,
        "|",
        shots.join(", "),
      );
    // Metres per second squared, degrees per second, degrees per second squared; then where the boat is in the picture, from -1 to 1; then metres.
    expect(worst.dive).toBeLessThan(1.4);
    expect(worst.push).toBeLessThan(18.5);
    expect(worst.rate).toBeLessThan(25);
    expect(worst.change).toBeLessThan(15);
    expect(worst.x).toBeLessThan(0.75);
    expect(worst.y).toBeLessThan(0.75);
    expect(worst.first).toBeLessThan(0.85); // from high above, the whole boat is much smaller than the rest
    expect(worst.low).toBeGreaterThan(1.5);
    expect(worst.near).toBeGreaterThan(5);
    expect(rounds).toBeGreaterThan(0);
  }
  if (process.env.SHOW)
    console.log(
      "looking south",
      ((100 * south) / frames).toFixed(0),
      "% of the time; shots",
      [...kinds]
        .map(([k, n]) => `${k} ${((100 * n) / frames).toFixed(0)}%`)
        .join(", "),
    );
  expect(south / frames).toBeGreaterThan(0.3);
  expect(kinds.size).toBeGreaterThan(visits(6, 4));
}, 180_000);

for (const [name, width, height, most] of [
  ["a laptop window", 1312, 848, 0.97],
  ["an upright phone", 390, 780, 1],
] as const)
  test(`all of the Baja is in the picture in ${name}`, () => {
    let far = 0,
      when = "";
    for (let seed = 0; seed < visits(BEGINNINGS, 5); seed++)
      film(
        seed,
        90,
        (d, t, { baja }) => {
          const r = reach(d, baja);
          if (r > far) {
            far = r;
            when = `${seed} ${d.kind} ${t.toFixed(1)} at ${d.distance.toFixed(1)} m`;
          }
        },
        15,
        width,
        height,
      );
    if (process.env.SHOW) console.log(name, "farthest", far.toFixed(2), when);
    expect(far).toBeLessThan(most);
  }, 30_000);

test("a flight across the lake leaves out its middle, and looks the same way before and after that", () => {
  // From both ends of the lake to the other one, and back to the boat.
  for (const [opening, x, z] of [
    [5, 8200, -1800],
    [1, -2560, 2690],
    [1, -422, 430],
  ]) {
    const p = new Vector3(),
      v = new Vector3(),
      a = new Vector3(),
      lastP = new Vector3(),
      lastV = new Vector3();
    let leaps = 0,
      push = 0,
      highest = 0,
      turned = 0,
      rose = 0,
      lastYaw = 0,
      still = 0,
      there = 0,
      back = 0;
    film(opening, 70, (d, t, { baja }, leapt) => {
      const i = Math.round(t * 60);
      p.copy(d.camera.position);
      v.copy(p).sub(lastP).multiplyScalar(60);
      a.copy(v).sub(lastV).multiplyScalar(60);
      if (i === 20 * 60)
        d.visit({ id: "far", where: () => ({ x, y: 4, z }), distance: 120 }, t);
      if (i === 40 * 60) d.home(t);
      if (leapt) {
        leaps++;
        turned = Math.max(turned, Math.abs(d.camera.yaw - lastYaw) * DEG);
        rose = Math.max(rose, Math.abs(p.y - lastP.y));
        expect(v.length()).toBeGreaterThan(20_000);
        // How fast it is now says nothing yet.
        still = 2;
      } else if (t > 20 && still-- <= 0) push = Math.max(push, a.length());
      if (t > 20) highest = Math.max(highest, p.y);
      if (!there && t > 21 && Math.hypot(d.focus.x - x, d.focus.z - z) < 1)
        there = t - 20;
      if (
        !back &&
        t > 41 &&
        Math.hypot(d.focus.x - baja.x, d.focus.z - baja.z) < 1
      )
        back = t - 40;
      lastP.copy(p);
      lastV.copy(v);
      lastYaw = d.camera.yaw;
    });
    if (process.env.SHOW)
      console.log({ opening, leaps, push, highest, turned, rose, there, back });
    expect(leaps).toBe(2);
    expect(there).toBeLessThan(8.5);
    expect(back).toBeLessThan(8.5);
    expect(highest).toBeLessThan(180);
    expect(turned).toBeLessThan(1);
    expect(rose).toBeLessThan(6);
    expect(push).toBeLessThan(400); // it covers 600 metres in 4 seconds
  }
});

test("the camera stays high above the shore for as long as it should, and still comes down smoothly", () => {
  for (const [seed, hold] of [
    [1, 0],
    [2, 4],
    [3, 7],
    [4, 20],
    [5, 60],
    [6, 180],
  ] as const) {
    const p = new Vector3(),
      v = new Vector3(),
      a = new Vector3(),
      lastP = new Vector3(),
      lastV = new Vector3();
    let left = 0,
      worst = 0,
      far = 0,
      lastYaw = 0,
      rate = 0;
    film(seed, hold + 30, (d, t, { baja }) => {
      d.waits = t < hold;
      p.copy(d.camera.position);
      v.copy(p).sub(lastP).multiplyScalar(60);
      a.copy(v).sub(lastV).multiplyScalar(60);
      if (t > 0.05) {
        worst = Math.max(worst, a.length() / d.distance);
        rate = Math.max(
          rate,
          Math.abs(wrap(d.camera.yaw - lastYaw)) * 60 * DEG,
        );
      }
      lastP.copy(p);
      lastV.copy(v);
      lastYaw = d.camera.yaw;
      if (!left && !d.opening) left = t;
      if (t > hold + 25) far = Math.max(far, reach(d, baja));
    });
    if (process.env.SHOW)
      console.log(
        `held for ${hold} s: left at ${left.toFixed(1)}, push ${worst.toFixed(2)}, turned ${rate.toFixed(0)}, reach ${far.toFixed(2)}`,
      );
    expect(left).toBeGreaterThanOrEqual(Math.max(5, hold));
    expect(left).toBeLessThan(Math.max(5.9, hold + 1.5));
    expect(worst).toBeLessThan(1.4);
    expect(rate).toBeLessThan(22);
    expect(far).toBeLessThan(1);
  }
}, 180_000);

test("no two visits go the same way", () => {
  const ways = new Set<string>();
  // The share of those that are alike needs many visits, but only the start of each.
  const beginnings = visits(BEGINNINGS, 16),
    long = visits(BEGINNINGS, 4);
  let alike = 0,
    pairs = 0,
    off = 0;
  for (let first = 0; first < beginnings; first++) {
    const places: { x: number; z: number; yaw: number }[] = [];
    for (let k = 0; k < 5; k++) {
      const shots: string[] = [];
      film(
        first + 1000 * k,
        first < long ? 100 : 26,
        (d, t, { baja }) => {
          if (d.kind !== shots.at(-1)) shots.push(d.kind);
          if (t === 25)
            places.push({
              x: baja.x,
              z: baja.z,
              yaw: Math.atan2(-baja.fx, -baja.fz),
            });
        },
        10,
        1600,
        900,
        first,
      );
      if (first < long) ways.add(shots.join(" "));
    }
    // Of the visits that begin with the same picture, few find the boat in the same place on the same heading 25 seconds later.
    for (let i = 0; i < places.length; i++)
      for (let j = 0; j < i; j++) {
        const a = places[i],
          b = places[j],
          apart = Math.hypot(a.x - b.x, a.z - b.z);
        pairs++;
        off += apart;
        if (apart < 15 && Math.abs(wrap(a.yaw - b.yaw)) * DEG < 20) alike++;
      }
  }
  if (process.env.SHOW)
    console.log(
      ways.size,
      "different ways through the first 100 seconds in",
      5 * long,
      "visits;",
      alike,
      "of",
      pairs,
      "pairs still alike after 25 s,",
      (off / pairs).toFixed(0),
      "m apart on average",
    );
  expect(alike / pairs).toBeLessThan(0.15);
  expect(ways.size).toBeGreaterThan(3.4 * long);
}, 180_000);

test("the still pictures line up with the first live one in every window", () => {
  // The page's own script has these numbers in it, so it must agree with the camera.
  for (const [wide, height] of [
    [0.4, 57],
    [0.5, 57],
    [1.45, 44],
    [2.4, 44],
  ])
    expect(openingHeight(wide)).toBeCloseTo(height, 5);
  const list: string[] = [];
  for (let first = 0; first < BEGINNINGS; first += visits(1, 5)) {
    const look = (wide: number) => {
        let yaw = 0,
          sky = 0,
          fov = 0;
        film(
          1,
          1 / 10,
          ({ camera }) => {
            yaw = camera.yaw;
            fov = camera.fov;
            sky = Math.tan(-camera.pitch) / Math.tan(fov / 2 / DEG);
          },
          10,
          1000 * wide,
          1000,
          first,
        );
        return { yaw, sky, fov };
      },
      { tall, wide } = SHAPES,
      stills = [look(tall.wide), look(wide.wide)];
    for (const shape of [
      0.42, 0.46, 0.5, 0.56, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.2, 1.33, 1.6, 1.78,
      2.2,
    ]) {
      const live = look(shape),
        turned =
          Math.abs(wrap(live.yaw - stills[shape <= tall.until ? 0 : 1].yaw)) *
          DEG,
        up = Math.tan(live.fov / 2 / DEG),
        still = shape <= tall.until ? tall : wide;
      if (turned > 0.25)
        list.push(`${first} at ${shape}: ${turned.toFixed(2)}°`);
      expect(live.sky).toBeCloseTo(SKY, 3);
      expect(live.fov).toBeCloseTo(openingHeight(shape), 3);
      expect(turned).toBeLessThan(0.8);
      // The still is at least as high and as wide as what the window shows.
      expect(still.up).toBeGreaterThan(up - 1e-3);
      expect(still.up * still.wide).toBeGreaterThan(up * shape * 0.98);
    }
  }
  if (process.env.SHOW)
    console.log(
      "turned away from the still by more than 0.25°:",
      list.join(", ") || "none",
    );
}, 180_000);

test("the mail boat does not hide the Baja while the picture opens", () => {
  let hidden = 0;
  const list: string[] = [],
    all = visits(4 * BEGINNINGS, BEGINNINGS);
  for (let seed = 0; seed < all; seed++)
    film(
      seed,
      DOWN,
      (d, t, { baja, mail }) => {
        const { x, y, z } = d.camera.position,
          over =
            y -
            ((y - 1) * Math.hypot(x - mail.x, z - mail.z)) /
              Math.hypot(x - baja.x, z - baja.z),
          to = (px: number, pz: number) => Math.atan2(x - px, z - pz),
          way = to(mail.x, mail.z),
          ends = [-1, 1].map((s) =>
            wrap(
              to(
                mail.x + (s * mail.fx * mail.length) / 2,
                mail.z + (s * mail.fz * mail.length) / 2,
              ) - way,
            ),
          ),
          at = wrap(to(baja.x, baja.z) - way),
          slack = 2 / Math.hypot(x - mail.x, z - mail.z);
        if (
          over < TALL.mail! &&
          Math.hypot(x - mail.x, z - mail.z) <
            Math.hypot(x - baja.x, z - baja.z) &&
          at > Math.min(...ends) - slack &&
          at < Math.max(...ends) + slack
        ) {
          hidden++;
          if (!list.at(-1)?.startsWith(`${seed} `))
            list.push(`${seed} at ${t.toFixed(1)}`);
        }
      },
      5,
    );
  if (process.env.SHOW)
    console.log(
      "hidden in",
      hidden,
      "of",
      5 * DOWN * all,
      "moments, visits",
      list.join(", "),
    );
  expect(hidden).toBeLessThan(10);
}, 180_000);
