/** Things the packed files and the code must agree on. */
import { expect, test } from "vitest";
import { SUN_AT } from "../draw/light";
import { OPENINGS } from "../openings";
import { PARTIES } from "../scene/places";
import { land, lake, waters } from "./world";

test("the shadows in shade.avif were made for the same sun that shines in the scene", () =>
  expect(land.sun).toEqual([...SUN_AT]));

test("the openings are on the north shore, and boats anchor in open water", () => {
  for (const { eye, toward } of OPENINGS) {
    expect(eye[2]).toBeLessThan(-400);
    expect(toward[1]).toBeGreaterThan(eye[2]);
    expect(waters.room(toward[0], toward[1])).toBeGreaterThan(-60);
  }
  for (const p of PARTIES) expect(lake.shore(p.x, p.z)).toBeGreaterThan(60);
});
