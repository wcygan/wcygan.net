/** Draws the five icons live, in the places where the page shows stills of them. */
import { kindle, kindled, snuff } from "../film/draw/kindle";
import { HOME_LINKS, type IconId } from "../links";
import file from "./icons.bin?url";
import { MOVES, START } from "./moves";
import { ROOM, fragment, vertex } from "./shaders";

export interface Icons {
  /** Draws from now on, or stops while nobody can see the icons. */
  run(on: boolean): void;
}

interface Shape {
  /** Its first corner, and the first of its triangles in bytes. */
  corner: number;
  start: number;
  count: number;
}

/** The order of the icons in the file. */
const ORDER: readonly IconId[] = [
  "github",
  "linkedin",
  "projects",
  "writing",
  "resume",
];
/** Bytes of a corner: three for its place, with two each, then its direction and its material. */
const CORNER = 12;
/** Milliseconds that it goes on after `run(false)`, while the menu fades. */
const FADING = 300;

/** Undoes what the packing did: the file holds only the differences between neighbours. */
export function unpack(bytes: ArrayBuffer) {
  const sizes = new Uint32Array(bytes, 0, 2 * ORDER.length);
  const corners = sizes.reduce((sum, n, i) => (i % 2 ? sum : sum + n), 0);
  const links = sizes.reduce((sum, n, i) => (i % 2 ? sum + n : sum), 0);
  const vertices = new ArrayBuffer(corners * CORNER);
  const places = new Int16Array(vertices);
  const rest = new Int8Array(vertices);
  const index = new Uint16Array(links);
  const shapes: Shape[] = [];
  let from = sizes.byteLength;
  let corner = 0;
  let start = 0;
  /** Each list begins at a multiple of four bytes. */
  const next = (length: number) => {
    const at = from;
    from += Math.ceil(length / 4) * 4;
    return at;
  };
  for (let n = 0; n < ORDER.length; n++) {
    const many = sizes[2 * n]!;
    const count = sizes[2 * n + 1]!;
    const place = new Int16Array(bytes, next(6 * many), 3 * many);
    const link = new Uint16Array(bytes, next(2 * count), count);
    const other = new Int8Array(bytes, next(4 * many), 4 * many);
    for (let k = 0; k < 3; k++)
      for (let i = 0, last = 0; i < many; i++)
        places[(corner + i) * (CORNER / 2) + k] = last += place[k * many + i]!;
    for (let k = 0; k < 4; k++)
      for (let i = 0, last = 0; i < many; i++)
        rest[(corner + i) * CORNER + 8 + k] = last += other[k * many + i]!;
    for (let i = 0, high = 0; i < count; i++) {
      index[start + i] = high - link[i]!;
      if (!link[i]) high++;
    }
    shapes.push({ corner, start: 2 * start, count });
    corner += many;
    start += count;
  }
  return { vertices, index, shapes };
}

/** Sends the models and the shader to the graphics card, and gives back how to draw one of them. */
export function prepare(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  bytes: ArrayBuffer,
) {
  const { vertices, index, shapes } = unpack(bytes);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const models = shapes.map(({ corner }) => {
    const model = gl.createVertexArray();
    gl.bindVertexArray(model);
    const at = corner * CORNER;
    // Places go up to 1.28 for 4000 steps, so 32767 of them are this far.
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, CORNER, at);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, CORNER, at + 8);
    gl.vertexAttribPointer(2, 1, gl.BYTE, false, CORNER, at + 11);
    for (const n of [0, 1, 2]) gl.enableVertexAttribArray(n);
    return model;
  });
  const triangles = gl.createBuffer();
  models.forEach((model, n) => {
    gl.bindVertexArray(model);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
    if (!n) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  });
  const turn = gl.getUniformLocation(program, "turn");
  const place = gl.getUniformLocation(program, "place");
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  return (id: IconId, t: number, large = 1) => {
    const n = ORDER.indexOf(id);
    const { start, count } = shapes[n]!;
    const move = MOVES[id](t);
    const scale = (32767 / 4000) * 1.28;
    gl.uniformMatrix3fv(
      turn,
      false,
      move.turn.map((x) => x * scale),
    );
    gl.uniform3f(place, move.at[0], move.at[1], large);
    gl.bindVertexArray(models[n]!);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, start);
  };
}

/**
 * Draws the icons of these links on a canvas in the stage above them. Null where
 * the browser can't do it, and then the stills stay.
 */
export async function bringToLife(
  links: HTMLElement,
  stage: HTMLElement,
  signal: AbortSignal,
  onLive: (live: boolean) => void,
): Promise<Icons | null> {
  if (typeof DecompressionStream === "undefined") return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  gl?.getExtension("KHR_parallel_shader_compile");
  const lit = kindle(gl, [[vertex, fragment]]);
  if (!gl || !lit) return null;
  stage.append(canvas);

  let frame = 0;
  let over = false;
  const stop = () => {
    over = true;
    cancelAnimationFrame(frame);
    canvas.remove();
    onLive(false);
  };
  canvas.addEventListener("webglcontextlost", stop, { signal });
  signal.addEventListener("abort", () => {
    stop();
    snuff(lit);
  });

  const [bytes] = await Promise.all([
    fetch(file, { signal }).then((answer) => {
      if (!answer.ok || !answer.body)
        throw new Error(`The icons are missing: ${answer.status}`);
      return new Response(
        answer.body.pipeThrough(new DecompressionStream("deflate-raw")),
      ).arrayBuffer();
    }),
    kindled(lit, () => {}, signal),
  ]);
  signal.throwIfAborted();
  if (over) return null;
  const draw = prepare(gl, lit.programs[0]!, bytes);

  const views = HOME_LINKS.map(({ icon }) => {
    const box = links.querySelector<HTMLElement>(`[data-icon=${icon}]`)!;
    return { icon, box, link: box.closest("a")!, t: START[icon], large: 0 };
  });
  /** Phones and tablets keep to 60 pictures a second. */
  const least = matchMedia("(pointer: coarse)").matches ? 12 : 0;
  let last = 0;
  let until = 0;
  /** From 0 to 1 in the first moments, so that the icons set out from the stills gently. */
  let begun = 0;

  const paint = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    begun = Math.min(1, begun + dt / 0.8);
    // Sizes as laid out: the menu's own small zoom while it opens must not count.
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    const ratio = Math.min(3, devicePixelRatio);
    const across = Math.round(width * ratio);
    const down = Math.round(height * ratio);
    if (canvas.width !== across) canvas.width = across;
    if (canvas.height !== down) canvas.height = down;
    const area = canvas.getBoundingClientRect();
    if (!area.width) return;
    const scale = across / area.width;

    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    for (const view of views) {
      const box = view.box.getBoundingClientRect();
      const size = box.width * scale * ROOM;
      const x = (box.left + box.width / 2 - area.left) * scale - size / 2;
      const y = (area.bottom - box.top - box.height / 2) * scale - size / 2;
      // The icon under the pointer gets larger and livelier.
      const hot = view.link.matches(":hover, :focus-visible") ? 1 : 0;
      view.large += (hot - view.large) * (1 - Math.exp(-dt * 10));
      view.t += dt * begun * (1 + 1.1 * view.large);
      gl.viewport(x, y, size, size);
      gl.scissor(x, y, size, size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      draw(view.icon, view.t, 1 + 0.14 * view.large);
    }
  };
  const tick = (now: number) => {
    if (over || now > until) {
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
    if (now - last >= least) paint(now);
  };

  return {
    run(on) {
      if (over) return;
      until = on ? Infinity : performance.now() + FADING;
      if (!on || frame) return;
      last = performance.now();
      paint(last);
      onLive(true);
      frame = requestAnimationFrame(tick);
    },
  };
}
