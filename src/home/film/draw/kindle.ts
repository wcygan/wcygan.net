/**
 * Gets the graphics card going. Phones take longer to prepare shaders than to do anything else at the start, so there are only three, they are large
 * instead of many, and work on them begins while the rest is still on its way.
 */
export interface Kindled {
  gl: WebGL2RenderingContext;
  programs: WebGLProgram[];
}

declare global {
  interface Window {
    /** What the page's first scripts have begun with: the graphics card, and then the shaders. Null where that is not possible. */ bayCard?: WebGL2RenderingContext | null;
    bayKindled?: Kindled | null;
  }
}

// The source of the next two is also written into the page's HTML, to run before any other script has arrived, so they must not use anything from outside.
/** Opens a canvas. */
export function openCard() {
  const gl = document.createElement("canvas").getContext("webgl2", {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  });
  gl?.getExtension("KHR_parallel_shader_compile");
  return gl; // without this Safari works on one shader after the other, and stops the page meanwhile
}
/** Starts on the shaders, without waiting for them. */
export function kindle(
  gl: WebGL2RenderingContext | null,
  shaders: string[][],
): Kindled | null {
  if (!gl) return null;
  const parts = shaders.map((codes) =>
    codes.map((code, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      return s;
    }),
  );
  return {
    gl,
    programs: parts.map((both) => {
      const p = gl.createProgram();
      for (const s of both) gl.attachShader(p, s);
      gl.linkProgram(p);
      return p;
    }),
  };
}

/** Gives the graphics back, because browsers allow only about 16 of these at once. */
export const snuff = ({ gl }: Kindled) =>
  gl.getExtension("WEBGL_lose_context")?.loseContext();

/**
 * Calls `ready` with the numbers of the shaders that can be used now: once for the first, and once for all others together. Whatever `ready` gives the
 * graphics card to do would hold up the questions about the rest.
 */
export async function kindled(
  { gl, programs }: Kindled,
  ready: (some: number[]) => void,
  signal?: AbortSignal,
) {
  const watch = gl.getExtension("KHR_parallel_shader_compile");
  let left = [...programs.keys()];
  for (;;) {
    // While a shader is not done, any other question about it would stop the page.
    const done = left.filter(
      (n) =>
        !watch ||
        gl.getProgramParameter(programs[n], watch.COMPLETION_STATUS_KHR) ||
        gl.isContextLost(),
    );
    if (
      done.length &&
      (left.length === programs.length || done.length === left.length)
    ) {
      for (const p of done.map((n) => programs[n]))
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
          throw new Error(
            `A shader failed: ${gl.getProgramInfoLog(p)} ${gl
              .getAttachedShaders(p)
              ?.map((s) => gl.getShaderInfoLog(s))
              .join(" ")}`,
          );
      ready(done);
      left = left.filter((n) => !done.includes(n));
      if (!left.length) return;
    }
    await new Promise((next) => setTimeout(next, 4));
    signal?.throwIfAborted();
  }
}
