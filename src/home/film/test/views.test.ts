import { expect, test } from "vitest";
import { Camera } from "../scene/math";
import { Mirror } from "../scene/views";

function lake() {
  const mirror = new Mirror(),
    camera = new Camera();
  camera.position.set(0, 4, 0);
  camera.lookAt(0, 0, -16);
  const lead = { x: 0, z: -16, fx: 1, fz: 0, speed: 12, length: 7 };
  const boats = [lead];
  function draw(force = false) {
    camera.update();
    mirror.look(camera);
    return mirror.renew(camera, lead, boats, 1 / 120, 200, 4, force);
  }
  return { camera, lead, boats, mirror, draw };
}

test("the reflection follows the lead boat between renders on a fast screen", () => {
  const { draw, lead, mirror } = lake();
  expect(draw()).toBe(true);
  for (let i = 1; i < 4; i++) {
    lead.x += 0.1;
    expect(draw()).toBe(false);
    expect(mirror.follow[2]).toBeCloseTo(0.1 * i);
  }
  expect(draw()).toBe(true);
  expect(mirror.follow[2]).toBe(0);
});

test("a turn, zoom, or resize refreshes the reflection immediately", () => {
  const { camera, draw } = lake();
  draw();
  camera.yaw += 0.02;
  expect(draw()).toBe(true);
  camera.fov *= 0.9;
  expect(draw()).toBe(true);
  expect(draw(true)).toBe(true);
});

test("motion of a second boat accumulates across reused frames", () => {
  const { boats, lead, draw } = lake();
  boats.push({ ...lead, x: 2 });
  draw();
  expect(draw()).toBe(false);
  expect(draw()).toBe(true);
});
