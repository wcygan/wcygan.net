/** What the film is drawn on before it goes to the screen, and the glow that the finish adds. */
import { STEP } from "./codes";
import type { Shader } from "./painter";

/** The glow is made from a copy a quarter as wide as the picture, and from this many smaller ones, each half as wide as the one before. */
const COPIES = 6;
/** How strong the glow is, and how many seconds it takes to come up. */
const GLOW = 0.08,
  RISES = 1.2;

/**
 * Something to draw on, with four samples for every pixel, so edges are smooth. The picture, what the lake mirrors and the paintings of trees all use this one kind,
 * because a graphics card prepares a shader once more for every other.
 */
export class Drawing {
  readonly frame: WebGLFramebuffer;
  width = 0;
  height = 0;
  private readonly color: WebGLRenderbuffer;
  private readonly depth: WebGLRenderbuffer;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.frame = gl.createFramebuffer();
    this.color = gl.createRenderbuffer();
    this.depth = gl.createRenderbuffer();
  }

  /** Returns whether anything changed. */
  resize(width: number, height: number) {
    if (this.width === width && this.height === height) return false;
    const { gl } = this;
    this.width = width;
    this.height = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    for (const [buffer, kind, place] of [
      [this.color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
      [this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
    ] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        4,
        kind,
        width,
        height,
      );
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        place,
        gl.RENDERBUFFER,
        buffer,
      );
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  /** Puts what was drawn onto a flat picture of the same size, with one color for each pixel. After that nothing is left here. */
  flatten(to: WebGLFramebuffer) {
    const { gl, width, height } = this;
    // Said while it is still being drawn on, this keeps the depth of every sample from ever going to memory.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST,
    );
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
  }

  dispose() {
    const { gl } = this;
    gl.deleteFramebuffer(this.frame);
    gl.deleteRenderbuffer(this.color);
    gl.deleteRenderbuffer(this.depth);
  }
}

interface Sheet {
  frame: WebGLFramebuffer;
  texture: WebGLTexture;
  width: number;
  height: number;
}

export class Picture extends Drawing {
  private flat: Sheet | null = null;
  private small: Sheet | null = null;
  private glow: Sheet | null = null;
  /** How strong the glow is by now, from 0 to 1. Until the first one is made, it stays at 0. */
  private risen = 0;
  private glowing = false;
  /** The shaders of the finish make up their own corners. */
  private readonly nothing: WebGLVertexArrayObject;

  constructor(
    private readonly card: WebGL2RenderingContext,
    private readonly bind: (unit: number, texture: WebGLTexture) => void,
    private readonly units: { seen: number; glow: number; spare: number },
  ) {
    super(card);
    this.nothing = card.createVertexArray();
  }

  private sheet(width: number, height: number, copies = 1): Sheet {
    const { card: gl } = this,
      texture = gl.createTexture(),
      frame = gl.createFramebuffer();
    this.bind(this.units.spare, texture);
    gl.texStorage2D(gl.TEXTURE_2D, copies, gl.RGBA8, width, height);
    for (const [name, value] of [
      [
        gl.TEXTURE_MIN_FILTER,
        copies > 1 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR,
      ],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    return { frame, texture, width, height };
  }

  resize(width: number, height: number) {
    if (!super.resize(width, height)) return false;
    const { card: gl } = this;
    for (const s of [this.flat, this.small, this.glow])
      if (s) {
        gl.deleteTexture(s.texture);
        gl.deleteFramebuffer(s.frame);
      }
    this.flat = this.sheet(width, height);
    const wide = Math.max(1, Math.ceil(width / 4)),
      high = Math.max(1, Math.ceil(height / 4));
    this.small = this.sheet(
      wide,
      high,
      Math.min(COPIES, Math.floor(Math.log2(Math.max(wide, high))) + 1),
    );
    this.glow = this.sheet(wide, high);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  /** Draws from one sheet onto another, or on the canvas. */
  private step(
    s: Shader,
    seen: Sheet,
    to: WebGLFramebuffer | null,
    wide: number,
    high: number,
  ) {
    const { card: gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.bindVertexArray(this.nothing);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, 0, wide, high);
    this.bind(this.units.seen, seen.texture);
    gl.uniform2f(s.at("uDot"), 1 / seen.width, 1 / seen.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
  }

  /** Makes a new glow from the last picture. */
  spread(s: Shader) {
    const { card: gl, flat, small, glow, units } = this;
    if (!flat || !small || !glow) return;
    // The browser refuses to draw on a picture that the shader could read at the same time.
    this.bind(units.glow, flat.texture);
    s.use();
    gl.uniform1i(s.at("uStep"), STEP.shrink);
    this.step(s, flat, small.frame, small.width, small.height);
    this.bind(units.seen, small.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(s.at("uStep"), STEP.spread);
    this.step(s, small, glow.frame, glow.width, glow.height);
    this.glowing = true;
  }

  /**
   * Call when everything is drawn. Puts the finished picture on the canvas, with the glow of an earlier one, or a new one if `glow` is given.
   * The first pictures have none, like the still that they follow. Then it comes up slowly.
   */
  finish(
    last: Shader,
    wide: number,
    high: number,
    passed: number,
    glow?: Shader,
  ) {
    const { card: gl, flat, units } = this;
    if (!flat || !this.glow) return;
    this.flatten(flat.frame);
    if (glow) this.spread(glow);
    if (this.glowing) this.risen = Math.min(1, this.risen + passed / RISES);
    this.bind(units.glow, this.glow.texture);
    last.use();
    gl.uniform1f(last.at("uGlowing"), GLOW * this.risen);
    this.step(last, flat, null, wide, high);
  }
}
