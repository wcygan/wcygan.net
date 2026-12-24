/** Things the packed files and the code must agree on. */
import { expect, test } from "vitest";
import { SUN_AT } from "../draw/light";
import { OPENINGS } from "../openings";
import { PARTIES } from "../scene/places";
import { land, lake, waters } from "./world";

test("the shadows in shade.avif were made for the same sun that shines in the scene", () =>
  expect(land.sun).toEqual([...SUN_AT]));

test("the film can begin on every side of the bay, and boats anchor in open water", () => {
  // High above the shore, or just off it.
  for (const { eye, toward } of OPENINGS) {
    expect(eye[1]).toBeGreaterThan(80);
    expect(lake.shore(eye[0], eye[2])).toBeLessThan(110);
    expect(waters.room(toward[0], toward[1])).toBeGreaterThan(-60);
    // Never into the evening sun, which is too bright from up there.
    const way =
        (Math.atan2(toward[0] - eye[0], eye[2] - toward[1]) * 180) / Math.PI,
      off = Math.abs(((way - SUN_AT[0] + 900) % 360) - 180);
    expect(off).toBeGreaterThan(35);
  }
  for (const side of [
    OPENINGS.filter((o) => o.eye[2] < -400),
    OPENINGS.filter((o) => o.eye[0] < -200),
    OPENINGS.filter((o) => o.eye[0] > 700),
  ])
    expect(side.length).toBeGreaterThan(3);
  for (const p of PARTIES) expect(lake.shore(p.x, p.z)).toBeGreaterThan(60);
});
