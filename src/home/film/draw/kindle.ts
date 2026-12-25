/**
 * Gets the graphics card going. Phones take longer to prepare shaders than to do almost anything else at the start, so work on them begins while the rest is
 * still on its way. Asking the card anything while it is busy with them would stop the page. So a worker prepares them first, on a canvas of its own. The browser
 * remembers them, and then the page's canvas gets the same ones in no time.
 */

/** Numbers in a buffer: [location in the shader, how many, their type, whether they are shares of 1, the first byte]. */
export type Slot = readonly [
  at: number,
  size: number,
  type: number,
  share: boolean,
  from: number,
];
/** How the numbers of one buffer are used, how many bytes belong together, and whether they are for a whole copy and not for one corner. */
export type Layout = readonly [
  slots: readonly Slot[],
  bytes: number,
  each: boolean,
];
/** The one way in which a shader is used. A graphics card finishes a shader only when it is first drawn with, once more for every other use. */
export interface Use {
  /** What it draws on: a Drawing with four samples and depth, some flat pictures, depth alone, or the canvas. */
  on: "drawing" | "flat" | "depth" | "canvas";
  /** How many pictures it draws at once. */
  pictures?: number;
  /** Its colors are blended over what is there. */
  blend?: boolean;
  /** Opacity says how many of a pixel's samples it covers. */
  leaves?: boolean;
  layouts: readonly Layout[];
}
export type Recipe = readonly [vertex: string, fragment: string, use: Use];

export interface Kindled {
  /** The page's own canvas, or null where drawing isn't possible. */
  open: () => WebGL2RenderingContext | null;
  /** Hands in a shader. Work on it begins at once. */
  add: (recipe: Recipe) => void;
  /** The shaders that were handed in since the last time. Once they are here, drawing with them makes nothing wait. */
  ready: () => Promise<WebGLProgram[]>;
  /** Gives the graphics back, because browsers allow only about 16 of these at once. With `all` false only the worker ends. */
  snuff: (all?: boolean) => void;
}

declare global {
  interface Window {
    /** The shaders that the first picture needs. They are in the page's HTML. */
    bayShaders?: Recipe[];
    /** What a script in there has begun with. */
    bayKindled?: Kindled;
  }
}

// The source of all functions below is also written into the page's HTML, to run before any other script has arrived, so they must not use anything from outside.

/** Opens a canvas, and asks for what the film will ask about later, while the card still has nothing to do. */
export function openCard(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  }) as WebGL2RenderingContext | null;
  // Without the first of these Safari works on one shader after the other, and stops the page meanwhile.
  gl?.getExtension("KHR_parallel_shader_compile");
  gl?.getExtension("EXT_texture_filter_anisotropic");
  return gl;
}

/** Compiles a shader, and waits until the graphics card has it. */
export async function link(
  gl: WebGL2RenderingContext,
  codes: readonly [vertex: string, fragment: string, ...more: unknown[]],
) {
  const watch = gl.getExtension("KHR_parallel_shader_compile"),
    p = gl.createProgram();
  for (const i of [0, 1] as const) {
    const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
    gl.shaderSource(s, codes[i]);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  gl.flush();
  // While it is not done, any other question about it would stop everything.
  while (
    watch &&
    !gl.getProgramParameter(p, watch.COMPLETION_STATUS_KHR) &&
    !gl.isContextLost()
  )
    await new Promise((next) => setTimeout(next, 3));
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(
      `A shader failed: ${gl.getProgramInfoLog(p)} ${gl
        .getAttachedShaders(p)
        ?.map((s) => gl.getShaderInfoLog(s))
        .join(" ")}`,
    );
  return p;
}

/** Draws a dot that nobody sees with a shader, in just the way the film will use it. */
export function tryOut(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  { on, pictures = 1, blend, leaves, layouts }: Use,
) {
  const frame = on === "canvas" ? null : gl.createFramebuffer(),
    colors = on === "depth" ? 0 : pictures,
    hold = (kind: number, place: number) => {
      const b = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      if (on === "drawing")
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, kind, 4, 4);
      else gl.renderbufferStorage(gl.RENDERBUFFER, kind, 4, 4);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, b);
    };
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  if (frame) {
    for (let i = 0; i < colors; i++) hold(gl.RGBA8, gl.COLOR_ATTACHMENT0 + i);
    if (on === "drawing" || on === "depth")
      hold(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    if (colors > 1)
      gl.drawBuffers(
        Array.from({ length: colors }, (_, i) => gl.COLOR_ATTACHMENT0 + i),
      );
  }
  gl.bindVertexArray(gl.createVertexArray());
  for (const [slots, bytes, each] of layouts) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, 3 * bytes, gl.STATIC_DRAW);
    for (const [at, size, type, share, from] of slots) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, share, bytes, from);
      if (each) gl.vertexAttribDivisor(at, 1);
    }
  }
  const set = (what: number, yes = false) =>
    yes ? gl.enable(what) : gl.disable(what);
  set(gl.BLEND, blend);
  set(gl.SAMPLE_ALPHA_TO_COVERAGE, leaves);
  set(gl.DEPTH_TEST, on === "drawing" || on === "depth");
  gl.depthMask(!blend); // browsers build another version of a shader for this too
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(program);
  // The picture of shadows is of another kind, so it can't share a unit with the others.
  gl.uniform1i(gl.getUniformLocation(program, "uShadow"), 1);
  gl.viewport(0, 0, 4, 4);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 2);
  gl.getError(); // waits until it is done
  gl.enable(gl.DEPTH_TEST); // the film leaves it on, and this may be the film's own canvas
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

/** Prepares each shader that it gets: compiles it and draws a dot with it. Up to four at the same time are done sooner than one after the other. */
export function workshop(
  gl: WebGL2RenderingContext,
  { link, tryOut }: Pick<Tools, "link" | "tryOut">,
) {
  const waiting: (() => void)[] = [];
  let free = 4;
  return async (recipe: Recipe) => {
    if (free) free--;
    else await new Promise<void>((go) => waiting.push(go));
    const program = await link(gl, recipe).finally(() => {
      const next = waiting.shift();
      if (next) next();
      else free++;
    });
    tryOut(gl, program, recipe[2]);
    return program;
  };
}

const TOOLS = { openCard, link, tryOut, workshop };
export type Tools = typeof TOOLS;

/** Begins with the shaders in a worker, and gives them to the page's own canvas after that. */
export function kindle(tools: Tools): Kindled {
  const { openCard, link, tryOut, workshop } = tools;
  let worker: Worker | null = null,
    gl: WebGL2RenderingContext | null | undefined,
    shop: ReturnType<typeof workshop> | undefined,
    made: Promise<WebGLProgram>[] = [];
  const open = () => {
      if (gl === undefined) gl = openCard(document.createElement("canvas"));
      return gl;
    },
    /** Does the worker's part here. */
    make = async (recipe: Recipe) =>
      (shop ??= workshop(open()!, tools))(recipe);
  // Opening the canvas stops the page for a moment, so it is shown first.
  requestAnimationFrame(() => setTimeout(open));
  /** For each shader that the worker got, whether it could prepare it, and who hears of that. */
  const said: Promise<boolean>[] = [],
    heard: ((well: boolean) => void)[] = [],
    /** While the worker keeps the card busy, that would answer the page only afterwards, and stop it meanwhile. */
    quiet = async () => {
      for (let n = -1; n < said.length; ) {
        n = said.length;
        await Promise.all(said);
      }
    };
  // Firefox, which leaves its vendor empty, doesn't remember shaders for other canvases.
  if (navigator.vendor && typeof OffscreenCanvas !== "undefined")
    try {
      const code = `const make=(${workshop})((${openCard})(new OffscreenCanvas(8,8)),{link:${link},tryOut:${tryOut}});let all=0;onmessage=({data})=>{const n=all++;make(data).then(()=>postMessage([n,true]),()=>postMessage([n,false]))}`;
      worker = new Worker(
        URL.createObjectURL(new Blob([code], { type: "text/javascript" })),
      );
      worker.onmessage = ({ data: [n, well] }) => heard[n](well);
      worker.onerror = () => heard.forEach((hear) => hear(false));
    } catch {
      /* then the page does it */
    }
  return {
    open,
    add(recipe) {
      let one: Promise<WebGLProgram>;
      if (worker) {
        const well = new Promise<boolean>((done) => {
          heard.push(done);
          worker!.postMessage(recipe);
          setTimeout(done, 9_000, false);
        });
        said.push(well);
        one = quiet().then(async () =>
          (await well) ? link(open()!, recipe) : make(recipe),
        );
      } else one = make(recipe);
      one.catch(() => {}); // whoever asks for them hears of it
      made.push(one);
    },
    ready: () => Promise.all(made.splice(0)),
    snuff(all = true) {
      worker?.terminate();
      worker = null;
      if (!all) return;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      gl ??= null;
    },
  };
}

/** All of the above, for whoever has loaded this file. */
export function kindleHere(recipes: readonly Recipe[]) {
  const all = kindle(TOOLS);
  for (const recipe of recipes) all.add(recipe);
  return all;
}
