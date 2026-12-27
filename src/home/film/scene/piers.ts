/** Piers, what they stand on, and who is on them. */
import { WHO, frame, reachOf, type Cast } from "./cast";
import { chair, mailbox, pole } from "./furniture";
import type { HeightMap } from "./heights";
import { clamp, gloss, type Shape } from "./kit";
import { DECK, type MailStop } from "./places";
import { CELL } from "./prints";

/** Piers at least this wide stand on pilings, like those of marinas. The others stand on thin pipes. */
const STURDY = 2.2;
const CHAIRS = [0xf4f1e8, 0x3b9c8f, 0xe4573d, 0x2f6fb3];

/** A deck from far away. */
export function deck(s: Shape, [x0, z0, x1, z1, width]: number[], n: number) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    yaw = Math.atan2(x1 - x0, z1 - z0),
    way = (((yaw % Math.PI) + Math.PI) % Math.PI) / Math.PI,
    // Pieces that cross differ a little in height, so their boards don't flicker through each other.
    y = DECK - 0.11 - 0.014 * (n % 4);
  s.at({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw }, () =>
    s.box(
      [0, y, 0],
      [width, 0.22, long],
      { hex: 0xa9a192, gloss: way },
      { hex: 0xd9d1c0, gloss: way },
    ),
  );
}

/** `wood` takes the decks, and `things` posts and furniture. */
export function piers(
  list: number[],
  stops: MailStop[],
  ground: HeightMap,
  random: () => number,
  wood: Shape,
  things: Shape,
  cast: Cast,
) {
  const all = Array.from({ length: list.length / 5 }, (_, i) => {
    const [x0, z0, x1, z1, width] = list.slice(5 * i, 5 * i + 5),
      long = Math.hypot(x1 - x0, z1 - z0) || 1;
    return {
      x0,
      z0,
      x1,
      z1,
      width,
      long,
      ux: (x1 - x0) / long,
      uz: (z1 - z0) / long,
    };
  });
  /** Whether another piece covers a place, with some room to spare. `near` are those that could. */
  const covered = (x: number, z: number, near: typeof all, spare: number) =>
    near.some((p) => {
      const u = clamp((x - p.x0) * p.ux + (z - p.z0) * p.uz, 0, p.long);
      return (
        Math.hypot(x - p.x0 - p.ux * u, z - p.z0 - p.uz * u) <
        p.width / 2 + spare
      );
    });
  let flags = 0;
  all.forEach((p, i) => {
    const { x0, z0, x1, z1, width, long, ux, uz } = p,
      sturdy = width >= STURDY,
      gap = sturdy ? 6 : 5,
      near = all.filter(
        (o) =>
          o !== p &&
          Math.hypot(o.x0 + o.x1 - x0 - x1, o.z0 + o.z1 - z0 - z1) <
            o.long + o.width + long + width + 4,
      );
    deck(wood, list.slice(5 * i, 5 * i + 5), i);
    for (let k = 1.4; k < long; k += gap)
      for (const e of [-1, 1]) {
        const out = width / 2 + (sturdy ? 0.08 : 0),
          x = x0 + ux * k - e * uz * out,
          z = z0 + uz * k + e * ux * out;
        if (covered(x, z, near, 0.1)) continue;
        if (sturdy) {
          things
            .post(x, z, -2, DECK + 1.05, 0.12, 0x7d6a55, 6)
            .post(x, z, DECK + 1.05, DECK + 1.12, 0.135, 0xefece2, 6);
          if (
            cast.perches.length < 12 &&
            long > 20 &&
            k > long * 0.5 &&
            (Math.round(k / gap) + i + e) % 4 === 0
          )
            cast.perches.push(x, DECK + 1.12, z);
        } else
          things.post(
            x,
            z,
            -1.8,
            DECK + (Math.round(k / gap) % 3 === 0 ? 0.55 : 0.04),
            0.045,
            gloss(0xd3d6d4, 0.4),
            4,
          );
      }
    // Some have a flag beside them on the lawn.
    const [fx, fz] = [x0 - ux * 5 - uz * 3, z0 - uz * 5 + ux * 3],
      high = ground.at(fx, fz);
    if (long > 14 && high > 0.4 && random() < 0.2 && flags < 4) {
      flags++;
      pole(things, fx, high, fz, 7.5);
      cast.flags.push(fx, high + 7.35, fz, CELL.usa, 1.7);
    }
    // At the ends of a marina's longest piers a buoy asks for slow boats.
    const [bx, bz] = [x1 + ux * 16, z1 + uz * 16];
    if (sturdy && long > 55 && random() < 0.6 && !covered(bx, bz, all, 6))
      cast.floats.push(0, bx, bz);
    if (
      long > 5 &&
      ground.at(x1, z1) < -1.2 &&
      !covered(x1, z1, near, 0.9) &&
      !stops.some(
        ({ edge: [a, b], box: [c, d] }) =>
          Math.hypot(x1 - a, z1 - b) < 9 || Math.hypot(x1 - c, z1 - d) < 9,
      )
    )
      idle(x1, z1, ux, uz, width, long);
  });
  for (const {
    box: [x, z],
    out: [ox, oz],
  } of stops)
    mailbox(things, x, DECK, z, Math.atan2(-ox, -oz) + Math.PI / 2);

  /** People at the end of a pier: feet over the edge, in chairs to watch the sun go down, with a fishing rod, or jumping in. */
  function idle(
    x: number,
    z: number,
    ux: number,
    uz: number,
    width: number,
    long: number,
  ) {
    const pick = random(),
      { at, yaw } = frame(x, z, ux, uz),
      put = (
        who: number,
        [px, pz]: readonly [number, number],
        y: number,
        turn = 0,
        more = 0,
      ) => cast.people.push(who, px, y, pz, yaw + turn, more);
    if (pick < 0.3)
      for (const k of width > 1.9 ? [-0.42, 0.36] : [0])
        put(WHO.dangles, at(k, 0.1), DECK, (random() - 0.5) * 0.2);
    else if (pick < 0.48 && width > 1.7) {
      const color = CHAIRS[Math.floor(random() * CHAIRS.length)];
      for (const k of [-1, 1]) {
        const place = at(k * Math.min(0.55, width / 2 - 0.45), 1.1);
        chair(things, place[0], DECK, place[1], yaw - k * 0.1, color);
        if (random() < 0.8) put(WHO.sits, place, DECK + 0.36, -k * 0.1);
      }
    } else if (pick < 0.58) {
      const place = at(0, 0.6),
        out = (right: number, up: number, ahead: number) =>
          reachOf([place[0], DECK, place[1]], yaw, right, up, ahead);
      things
        .tube(
          [out(0.12, 1.02, 0.28), out(0.13, 1.5, 0.95), out(0.13, 2.25, 2.5)],
          (t) => 0.015 - 0.01 * t,
          0x3a2c22,
          4,
          false,
        )
        .soft(out(0.7, 0.16, -0.1), [0.4, 0.32, 0.3], 0xf4f1e8, 0.04);
      put(WHO.fishes, place, DECK);
    } else if (pick < 0.68) put(WHO.looks, at(0.3, 1.2), DECK, random() - 0.5);
    else if (pick < 0.75 && long > 16 && width > 1.5)
      for (let k = 0; k < 3; k++) put(WHO.jumps, at(0, 0), DECK, 0, k);
    if (random() < 0.16)
      put(WHO.swims, at((random() - 0.5) * 9, -4 - random() * 5), 0);
  }
}
