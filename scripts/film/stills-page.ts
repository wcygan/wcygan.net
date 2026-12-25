/** Draws the still pictures of the film. `stills.ts` loads this in a page of the development server. It is never part of the site. */
import { kindleHere, type Kindled } from "../../src/home/film/draw/kindle";
import { SHADERS } from "../../src/home/film/draw/shaders";
import { load } from "../../src/home/film/load/index";
import { BEGINNINGS, SHAPES, SKY } from "../../src/home/film/openings";
import { start } from "../../src/home/film/scene/index";

export type Shape = keyof typeof SHAPES;
/** One moment of the film: how it begins, the route, and the seconds since then. */
export type Instant = readonly [
  beginning: number,
  seed: number,
  seconds: number,
];

const never = new Promise<never>(() => {}),
  room = document.createElement("div"),
  label = document.createElement("div");
document.body.replaceChildren(room, label);
document.body.style.margin = "0";
room.style.position = "relative";

const next = () => new Promise(requestAnimationFrame);
/** The film notices its new size only after a moment. */
async function resize(width: number, height: number) {
  Object.assign(room.style, { width: `${width}px`, height: `${height}px` });
  for (let i = 0; i < 3; i++) await next();
}

/** Opens the film at its first moment, where it stays, with the file for one shape of the picture. With `all`, it also gets what arrives after the first live picture. */
async function open(
  beginning: number,
  seed: number,
  shape: Shape,
  width: number,
  height: number,
  all: boolean,
) {
  await resize(width, height);
  const lit = kindleHere(SHADERS),
    gl = lit.open()!,
    canvas = gl.canvas as HTMLCanvasElement,
    parts = load(
      { n: beginning, tall: shape === "tall" },
      new AbortController().signal,
      () => {},
    );
  let asked = false;
  const first: Kindled = {
    ...lit,
    add() {},
    ready() {
      if (asked) return never;
      asked = true;
      return lit.ready();
    },
  };
  canvas.style.cssText = "display: block; width: 100%; height: 100%";
  performance.clearMarks();
  const scene = await start({
    gl,
    kindled: all ? lit : first,
    shaders: SHADERS,
    shown: Promise.resolve(),
    canvas,
    room,
    label,
    parts: all ? parts : { ...parts, later: () => never },
    beginning,
    seed,
    playing: false,
  });
  if (all) {
    while (
      !["all shaders", "baja", "details"].every(
        (name) => performance.getEntriesByName(`bay ${name}`).length,
      )
    )
      await next();
    for (let i = 0; i < 20; i++) await next();
  }
  scene.inspect.hold(0);
  return {
    ...scene,
    /** What is on the canvas now, as a data URL. */
    picture: () => canvas.toDataURL("image/png"),
    close() {
      scene.dispose();
      canvas.remove();
    },
  };
}

/** The first live picture of a beginning in both shapes, with some room to spare around what a window shows of it. */
async function still(beginning: number, high: number) {
  const pictures = {} as Record<Shape, string>;
  for (const [shape, { wide, up }] of Object.entries(SHAPES) as [
    Shape,
    { wide: number; up: number },
  ][]) {
    const { inspect, picture, close } = await open(
        beginning,
        1,
        shape,
        Math.round(high * wide),
        high,
        false,
      ),
      { director } = inspect;
    director.cut(0);
    const { camera, distance } = director,
      { x, y, z } = camera.position,
      { yaw } = camera,
      down = SKY * up;
    inspect.from(
      [x, y, z],
      [
        x - Math.sin(yaw) * distance,
        y - down * distance,
        z - Math.cos(yaw) * distance,
      ],
      (Math.atan(up) * 360) / Math.PI,
    );
    pictures[shape] = picture();
    close();
  }
  return pictures;
}

/** A moment of the film with everything in it. */
async function moment(
  [beginning, seed, seconds]: Instant,
  width: number,
  height: number,
) {
  const { inspect, picture, close } = await open(
    beginning,
    seed,
    "wide",
    width,
    height,
    true,
  );
  inspect.step(seconds);
  // The glow, the wind and the shadows come up slowly.
  for (let i = 0; i < 90; i++) inspect.step(0);
  const url = picture();
  close();
  return url;
}

const stills = { count: BEGINNINGS, still, moment };
export type Stills = typeof stills;
Object.assign(window, { stills });
