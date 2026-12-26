/**
 * Puts everything on the graphics card and draws it, with a few shaders and without a scene graph: first the shadows around the boat, then what the
 * lake mirrors, then the wind and the wakes on it, then the picture, and last its finish.
 */
import { ACROSS, BLOCK, DOWN, NORTH, WEST, cornerOf } from "../pack/lake";
import type { Woods } from "../scene/grove";
import { clamp, type Mesh } from "../scene/kit";
import {
  AS,
  CELL,
  DOME,
  KIND,
  KINDS,
  ON,
  SIDES,
  STRIP,
  TILES,
  VIEW,
  type ShaderName,
} from "./codes";
import type { Layout } from "./kindle";
import { Drawing, Picture } from "./picture";
import {
  AFLOAT,
  AFLOAT_BYTES,
  CORNER,
  DROP,
  LEAF,
  PLACE,
  PLACED,
  TREE,
  TREE_BYTES,
} from "./uses";
import { View } from "./view";

/** A whole tree. Each corner takes 24 bytes: its place in 3 floats, its place in the picture of leaves in 2, and its light in 4 bytes. */
export interface Crown {
  corners: ArrayBuffer;
  index: Uint16Array | Uint32Array;
  /** Its width as a share of its height. */ wide: number;
}

/** Something to draw, once or in copies. */
export interface Solid {
  vao: WebGLVertexArrayObject;
  count: number;
  type: number;
  /** How many copies to draw now. */
  copies: number;
  /** Where it shows: a sum of numbers from ON. */
  on: number;
  picture?: WebGLTexture;
  /** For the ground: the part of the world that its picture covers. */
  box?: readonly number[];
  /** Only its outside is drawn. */
  oneSided?: boolean;
  /** The block that all of it stands in. */
  block?: number;
  /** For something with a part in every block: its first triangle corner in each, and the end of the last one. */
  starts?: Uint32Array;
  /** Where the corners end that show in the shadows, and those that show in the lake's mirror, if not all of them do. */
  ends?: readonly [shadow: number, mirror: number];
  /** What goes along when it is taken away. */
  own?: WebGLBuffer[];
}

/** How many blocks there are, and a ball around everything in one: the height of its middle, and its radius. */
const BLOCKS = ACROSS * DOWN,
  MIDDLE = 30,
  RADIUS = 295,
  /** Dots from side to side of a block in the maps of the shore and its shade. */
  DOTS = 192;

export interface Moment {
  time: number;
  /** Seconds on the clock since the picture before. They pass even while the film stands still. */
  passed: number;
  view: View;
  /** The way ahead, and how far it is from there to the right edge and to the upper edge of the picture, one metre away. */
  ahead: readonly number[];
  side: readonly number[];
  up: readonly number[];
  /** How many times as wide as high the picture is, and how much the lens magnifies. */
  aspect: number;
  lens: number;
  /** The camera below the lake that sees what it mirrors, or null for a lake that only mirrors the sky. */
  mirrored: View | null;
  /** Whether to take a new picture of that, or use the last one again. */
  reflect: boolean;
  /** Where the boat is that the camera follows, and how far it has come since the last picture of what the lake mirrors. */
  follow: readonly number[];
  /** The sun as a camera, how far to stand off a surface when asking whether it is in shadow, and whether to take a new picture of the shadows. */
  sun: View;
  edge: number;
  shadows: boolean;
  /** Whether to find the soft glow around bright things again. It changes too slowly to do that every time. */
  glow: boolean;
  /** Metres to where trees stop being drawn. */
  reach: number;
  /** Where the glow of the sun is on the screen, how strong it is, and how many times as bright as in the open everything is shown. */
  glare: readonly number[];
  /** x, z, radius and strength of the pointer's gusts, and their directions. */
  gusts: Float32Array;
  ways: Float32Array;
}

/** A buffer, how its numbers are used, and the first byte to use. */
type Part = [buffer: WebGLBuffer, layout: Layout, from?: number];
const BY2 = 0x1403,
  BY4 = 0x1405;

/** Numbers that change while the scene runs, with their copy on the graphics card. */
export class Live {
  readonly buffer: WebGLBuffer;
  readonly bytes: Uint8Array;
  readonly floats: Float32Array;
  readonly shorts: Int16Array;
  readonly words: Uint32Array;
  constructor(
    private readonly gl: WebGL2RenderingContext,
    size: number,
  ) {
    const all = new ArrayBuffer(size);
    this.bytes = new Uint8Array(all);
    this.floats = new Float32Array(all);
    this.shorts = new Int16Array(all);
    this.words = new Uint32Array(all);
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, size, gl.DYNAMIC_DRAW);
  }
  /** Sends the bytes from one place to another. */
  send(from = 0, to = this.bytes.length) {
    if (to > from) {
      const { gl } = this;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, from, this.bytes, from, to - from);
    }
  }
}

/** A shader with the places of its settings. */
export class Shader {
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  /** Asks for all `names` at once, because every question makes the page wait until the graphics card has done what it was told before. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
    names: string,
  ) {
    for (const name of names.split(" "))
      this.places.set(name, gl.getUniformLocation(program, name));
  }
  use() {
    this.gl.useProgram(this.program);
  }
  has(name: string) {
    return this.places.has(name);
  }
  at(name: string) {
    const place = this.places.get(name);
    if (place === undefined) throw new Error(`Nobody asked for ${name}`);
    return place;
  }
}

/** The settings of each shader. */
const SETTINGS: Record<ShaderName, string> = {
  solid:
    "uClip uEye uTime uPass uNoise uSunward uEdge uTexel uShaded uShade uNearBox uShadow uBox uPicture uSky",
  leaf: "uClip uEye uTime uPass uNoise uGust uGustWay uAs uFrom uShow uLeaves uPicture",
  lake: "uClip uEye uTime uPass uNoise uScreen uMirrored uFollow uMirrorOn uMirror uWaves uSky uTrail uBreeze uStirred uAhead uSide uUp uTurn uClouds",
  surface:
    "uClip uEye uTime uKind uNoise uSunward uEdge uTexel uShaded uShade uNearBox uShadow uGust uGustWay uNear uFar",
  finish: "uTime uDot uGrade uGlare uGlowing uSeen uGlow",
  shadow: "uClip uEye",
  glass: "uClip uEye uNoise uShade uNearBox uSky",
  spray: "uClip uEye uTime uScreen uNoise uShade uNearBox",
  glow: "uDot uStep uSeen",
};

/** Colors, one byte each for red, green, blue and opacity, or for only the first one or two of them. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Seconds until shadows are as dark as they get once their shader is there, and until the wind and the wakes are up. The first picture has none of them, like the still that it follows. */
const DARKENS = 0.5,
  STIRS = 1.2;
/** Every picture has its own unit, so most never have to be bound again. The spare one is for getting pictures ready. */
const UNIT = {
    uNoise: 0,
    uShade: 1,
    uShadow: 2,
    uPicture: 3,
    uLeaves: 4,
    uClouds: 5,
    uNear: 6,
    uFar: 7,
    uMirror: 8,
    uWaves: 9,
    uSky: 10,
    uTrail: 11,
    uSeen: 12,
    uGlow: 13,
    uBreeze: 14,
  } as const,
  SPARE = 15;
interface Finish {
  /** Keep smaller copies too, for when it is far away. */ mips?: boolean;
  /** At most this many copies of all sizes. */ copies?: number;
  /** How well it holds up when seen from the side. */ slant?: number;
  /** Whether it repeats sideways, 1, and also up and down, 3. */ repeat?: number;
}

export class Painter {
  /** For counting. */
  calls = 0;
  triangles = 0;
  private readonly solids: Solid[] = [];
  /** What can be seen through, drawn over the lake. */
  private readonly glass: Solid[] = [];
  /** Trees on cards, and the few drawn whole. */
  private readonly trees: (Solid & { as: number })[] = [];
  /** What lies on the lake, by its KIND, and what flies over it. First comes the lake itself. */
  private readonly afloat: (Solid & { kind: number })[] = [];
  private readonly sprays: Solid[] = [];
  /** Those that are ready. */
  private readonly shaders: Partial<Record<ShaderName, Shader>> = {};
  /** Only these programs have lighting or time settings that change each frame. */
  private readonly changing: Shader[] = [];
  /** The simpler one that solid things had in the first picture. The lake goes on mirroring them with it: between waves, nobody misses the rest. */
  private simple!: Shader;
  /** The one for trees that the lake mirrors. Until it is there, the usual one also does that. */
  private mirrorer: Shader | null = null;
  private readonly smooth: EXT_texture_filter_anisotropic | null;
  /** For what the shaders draw by themselves, out of nothing. */
  private readonly bare: WebGLVertexArrayObject;
  /** Places something once, where it was drawn. Like every buffer of copies it has room for two at least, because for a single one Safari prepares the shader again. */
  private readonly still: WebGLBuffer;
  private readonly shadow: WebGLFramebuffer;
  /** How dark shadows are by now, and how much wind and wakes there are, from 0 to 1. */
  private darkened = 0;
  private stirred = 0;
  /** What the lake mirrors is drawn on the first, and then lies flat in the second. */
  private readonly mirror: Drawing;
  private readonly mirrored: {
    frame: WebGLFramebuffer;
    texture: WebGLTexture | null;
  };
  /** What changes slowly across the lake, at half size: in one picture how the water leans where boats have been, and how much foam is there. In the other the wind, the sun and the depth. */
  private readonly trail: {
    frame: WebGLFramebuffer;
    textures: WebGLTexture[];
    width: number;
    height: number;
  };
  /** The disc that holds the whole sky, and whether it has to be painted. */
  private readonly dome: { frame: WebGLFramebuffer; texture: WebGLTexture };
  private stale = true;
  readonly picture: Picture;
  private readonly rows = new Float32Array(12);
  /** How the camera below the lake saw the world when it took its last picture. */
  private readonly below = new Float32Array(16);
  private clouds: WebGLTexture | null = null;
  private forest: WebGLTexture | null = null;
  private clothes: WebGLTexture | null = null;
  private turn = 0;
  /** Blocks that may be in the picture that is being drawn: each as a 1, and then the numbers of the first `many` as a list. */
  private readonly inView = new Uint8Array(BLOCKS);
  private readonly seen = new Uint16Array(BLOCKS);
  private many = 0;
  private readonly squares = new Uint8Array(ACROSS / 4);
  /** Blocks that are there up close, so nothing solid of them shows as from far away: each as a 1. */
  readonly close = new Uint8Array(BLOCKS);
  /** How much shows of the trees that stand in each block as seen from far away, from 0 to 1. */
  readonly groves = new Float32Array(BLOCKS).fill(1);
  /** Those trees, and for some blocks where theirs begin. */
  private woods: {
    places: WebGLBuffer;
    starts: Uint32Array;
    vaos: Map<number, WebGLVertexArrayObject>;
  } | null = null;
  private readonly maps: { uShade: WebGLTexture; uNear: WebGLTexture };
  /** The part of these maps that counts now: x and z of its middle, half its width, and how much it counts. */
  private around: readonly number[] = [0, 0, 1, 0];

  /** What is still to be sent. Browsers stop the page when a lot goes to a graphics card that is busy with shaders, so all of it waits until `send`. */
  private later: (() => void)[] | null = [];

  /** Things can be put here at once, but nothing can be drawn before `begin` was called for the FIRST shaders, and then `send`. `shadowSize` is the width in pixels of the picture of shadows, which is half as high. */
  constructor(
    readonly gl: WebGL2RenderingContext,
    private readonly shadowSize: number,
  ) {
    this.smooth = gl.getExtension("EXT_texture_filter_anisotropic");
    gl.disable(gl.DITHER);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const still = new Float32Array((2 * PLACED) / 4);
    still[0] = still[5] = still[10] = 1;
    new Uint8Array(still.buffer).fill(255, 96, 100);
    this.still = this.buffer(still);
    // Until the real ones arrive, every unit holds a single black dot.
    for (const unit of Object.values(UNIT))
      if (unit !== UNIT.uShadow) this.bind(unit, this.texture(gl.RGBA8, 1, 1));

    const map = () =>
      this.texture(gl.R8, TILES * DOTS, TILES * DOTS, null, { repeat: 3 });
    this.maps = { uShade: map(), uNear: map() };
    this.bind(UNIT.uShade, this.maps.uShade);
    this.bind(UNIT.uNear, this.maps.uNear);

    const shadow = gl.createTexture();
    this.bind(UNIT.uShadow, shadow);
    gl.texStorage2D(
      gl.TEXTURE_2D,
      1,
      gl.DEPTH_COMPONENT24,
      shadowSize,
      shadowSize / 2,
    );
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    ])
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    this.shadow = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      shadow,
      0,
    );
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.mirror = new Drawing(gl);
    this.mirrored = { frame: gl.createFramebuffer(), texture: null };
    this.trail = {
      frame: gl.createFramebuffer(),
      textures: [],
      width: 0,
      height: 0,
    };
    this.dome = {
      frame: gl.createFramebuffer(),
      texture: this.texture(gl.RGBA8, DOME, DOME, null, { mips: true }),
    };
    this.bind(UNIT.uSky, this.dome.texture);
    this.hold(this.dome.frame, this.dome.texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.bare = gl.createVertexArray();
    // The shader makes up the corners of the lake, but Safari would prepare it again for corners without any numbers.
    this.addAfloat(
      new Live(gl, 4 * AFLOAT_BYTES),
      new Uint16Array([0, 1, 2, 2, 1, 3]),
      KIND.breeze,
    );
    this.picture = new Picture(gl, (unit, t) => this.bind(unit, t), {
      seen: UNIT.uSeen,
      glow: UNIT.uGlow,
      spare: SPARE,
    });
  }

  /** From now on this shader can be used. */
  begin(name: ShaderName, program: WebGLProgram) {
    const { gl } = this,
      s = new Shader(gl, program, SETTINGS[name]);
    if (name === "leaf" && this.shaders.leaf) this.mirrorer = s;
    else this.shaders[name] = s;
    if (name === "solid") this.simple ??= s;
    if (name !== "shadow" && name !== "glow") this.changing.push(s);
    s.use();
    for (const [setting, unit] of Object.entries(UNIT))
      if (s.has(setting)) gl.uniform1i(s.at(setting), unit);
    this.settle(s);
  }
  /** Tells a shader what never changes after the data is there. */
  private settle(s: Shader) {
    const { gl } = this;
    s.use();
    if (s.has("uShow")) gl.uniform1f(s.at("uShow"), 1);
    if (s.has("uTurn")) gl.uniform1f(s.at("uTurn"), this.turn);
  }
  /** Sends what was kept, and from then on everything at once. */
  send() {
    const { later } = this;
    this.later = null;
    later?.forEach((f) => f());
  }
  private soon(f: () => void) {
    if (this.later) this.later.push(f);
    else f();
  }

  // ---- What is drawn

  private buffer(
    data: AllowSharedBufferSource,
    kind: number = this.gl.ARRAY_BUFFER,
  ) {
    const { gl } = this,
      b = gl.createBuffer();
    this.soon(() => {
      gl.bindVertexArray(null);
      gl.bindBuffer(kind, b);
      gl.bufferData(kind, data, gl.STATIC_DRAW);
    });
    return b;
  }
  live(bytes: number) {
    return new Live(this.gl, bytes);
  }

  /** Describes how numbers lie in their buffers, and which triangles they make. */
  private arrange(index: WebGLBuffer | null, ...parts: Part[]) {
    const { gl } = this,
      vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [buffer, [slots, bytes, each], from = 0] of parts) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [at, size, type, share, first] of slots) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, type, share, bytes, from + first);
        if (each) gl.vertexAttribDivisor(at, 1);
      }
    }
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null);
    return vao;
  }

  /** Corners of something solid, and what places its copies. */
  private solidCorners(
    index: WebGLBuffer,
    corners: WebGLBuffer,
    places: WebGLBuffer,
    first: number,
  ) {
    return this.arrange(
      index,
      [corners, CORNER],
      [places, PLACE, first * PLACED],
    );
  }
  /** The same for trees. */
  private treeCorners(
    index: WebGLBuffer,
    corners: WebGLBuffer,
    places: WebGLBuffer,
    first: number,
  ) {
    return this.arrange(
      index,
      [corners, LEAF],
      [places, TREE, first * TREE_BYTES],
    );
  }

  private readonly known = new Map<
    ArrayBuffer,
    { corners: WebGLBuffer; index: WebGLBuffer; count: number; type: number }
  >();
  private loaded({
    corners,
    index,
  }: {
    corners: ArrayBuffer;
    index: Uint16Array | Uint32Array;
  }) {
    let k = this.known.get(corners);
    if (!k) this.known.set(corners, (k = this.shape({ corners, index })));
    return k;
  }
  private shape({
    corners,
    index,
  }: {
    corners: ArrayBuffer;
    index: Uint16Array | Uint32Array;
  }) {
    return {
      corners: this.buffer(corners),
      index: this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER),
      count: index.length,
      type: index.BYTES_PER_ELEMENT === 2 ? BY2 : BY4,
    };
  }

  /** Sends shapes to the graphics card ahead of time. */
  keep(
    ...meshes: { corners: ArrayBuffer; index: Uint16Array | Uint32Array }[]
  ) {
    for (const m of meshes) this.loaded(m);
  }

  /**
   * Something solid that shows in some places (ON). `places` holds PLACED bytes for each copy, of which `first` is the first one of this thing; without them it just stands where it is.
   * With `once`, nothing else has its shape, and it can be taken away again.
   */
  add(
    mesh: Mesh,
    on: number,
    {
      places,
      first = 0,
      glass,
      once,
      copies = places ? 0 : 1,
      ...more
    }: {
      places?: Live;
      first?: number;
      glass?: boolean;
      once?: boolean;
    } & Partial<
      Pick<
        Solid,
        "copies" | "picture" | "box" | "oneSided" | "block" | "starts" | "ends"
      >
    > = {},
  ): Solid {
    const { corners, index, count, type } = once
        ? this.shape(mesh)
        : this.loaded(mesh),
      s: Solid = {
        vao: this.solidCorners(
          index,
          corners,
          places?.buffer ?? this.still,
          first,
        ),
        count,
        type,
        copies,
        on,
        own: once ? [corners, index] : undefined,
        ...more,
      };
    (glass ? this.glass : this.solids).push(s);
    return s;
  }
  /** Takes away something that was added with `once`, together with its picture. */
  remove(s: Solid) {
    const { gl, solids } = this;
    solids.splice(solids.indexOf(s), 1);
    gl.deleteVertexArray(s.vao);
    for (const b of s.own ?? []) gl.deleteBuffer(b);
    if (s.picture) gl.deleteTexture(s.picture);
  }

  /** Something solid that changes its shape all the time, with corners as in a Mesh. */
  addLive(corners: Live, index: Uint16Array, on: number): Solid {
    const s: Solid = {
      vao: this.solidCorners(
        this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER),
        corners.buffer,
        this.still,
        0,
      ),
      count: index.length,
      type: BY2,
      copies: 1,
      on,
    };
    this.solids.push(s);
    return s;
  }

  /** The upright rectangle on which the picture of a tree is drawn. */
  private readonly card = (() => {
    const at = new Float32Array(24);
    [-1, 0, 1, 0, 1, 1, -1, 1].forEach((v, i) => {
      at[6 * (i >> 1) + (i & 1)] = v;
    });
    return { corners: at.buffer, index: new Uint16Array([0, 1, 2, 0, 2, 3]) };
  })();
  /** Trees of one kind, drawn whole, or without a crown any trees on cards. */
  addTrees(places: Live, first: number, crown?: Crown): Solid {
    const { corners, index, count, type } = this.loaded(crown ?? this.card),
      s = {
        vao: this.treeCorners(index, corners, places.buffer, first),
        count,
        type,
        copies: 0,
        on: crown ? ON.screen : ON.screen | ON.mirror,
        as: crown ? AS.whole : AS.card,
      };
    this.trees.push(s);
    return s;
  }

  /** All trees as they are seen from far away. Nobody sorts them. Those that were there before go. */
  setWoods({ all, starts }: Woods) {
    const { gl, woods } = this;
    if (woods) {
      gl.deleteBuffer(woods.places);
      for (const vao of woods.vaos.values()) gl.deleteVertexArray(vao);
    }
    this.woods = { places: this.buffer(all), starts, vaos: new Map() };
  }

  /** Something on the lake, with AFLOAT_BYTES for each corner, or spray if it has no `kind`, with DROP_BYTES for each drop. */
  addAfloat(corners: Live, index: Uint16Array, kind?: number): Solid {
    const s: Solid = {
      vao: this.arrange(this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER), [
        corners.buffer,
        kind === undefined ? DROP : AFLOAT,
      ]),
      count: index.length,
      type: BY2,
      copies: 1,
      on: ON.screen,
    };
    if (kind === undefined) this.sprays.push(s);
    else this.afloat.push(Object.assign(s, { kind }));
    return s;
  }

  // ---- Pictures

  private bind(unit: number, texture: WebGLTexture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  /** `kind` is the format on the graphics card. */
  private texture(
    kind: number,
    width: number,
    height: number,
    pixels: Uint8Array | null = null,
    { mips = false, slant = 1, repeat = 0, copies = 99 }: Finish = {},
  ) {
    const { gl, smooth } = this,
      t = gl.createTexture(),
      format = kind === gl.R8 ? gl.RED : kind === gl.RG8 ? gl.RG : gl.RGBA,
      fill = () => {
        this.bind(SPARE, t);
        gl.texStorage2D(
          gl.TEXTURE_2D,
          mips
            ? Math.min(
                copies,
                Math.floor(Math.log2(Math.max(width, height))) + 1,
              )
            : 1,
          kind,
          width,
          height,
        );
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        if (pixels)
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            0,
            0,
            width,
            height,
            format,
            gl.UNSIGNED_BYTE,
            pixels,
          );
        for (const [name, value] of [
          [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR],
          [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, repeat & 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, repeat & 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, name, value);
        if (smooth && slant > 1)
          gl.texParameterf(
            gl.TEXTURE_2D,
            smooth.TEXTURE_MAX_ANISOTROPY_EXT,
            slant,
          );
        if (mips && pixels) gl.generateMipmap(gl.TEXTURE_2D);
      };
    if (pixels) this.soon(fill);
    else fill();
    return t;
  }

  /** How wind waves lean, and how rough they are, in a pattern that repeats. */
  setWaves({ width, height, data }: Pixels) {
    this.bind(
      UNIT.uWaves,
      this.texture(this.gl.RGBA8, width, height, data, {
        mips: true,
        slant: 4,
        repeat: 3,
      }),
    );
  }
  /** Soft blobs, foam and grain that repeat. */
  setNoise({ width, height, data }: Pixels) {
    this.bind(
      UNIT.uNoise,
      this.texture(this.gl.RGBA8, width, height, data, {
        mips: true,
        slant: 4,
        repeat: 3,
      }),
    );
  }
  /**
   * One block in the maps of the shore around the boat: the heights below which it hides the sun, or coded distances to it. A place always lies at the same spot in them,
   * so a block takes the place of the one TILES farther on.
   */
  map(which: "uShade" | "uNear", n: number, data: Uint8Array) {
    const [x, z] = cornerOf(n),
      slot = (at: number) => {
        const k = Math.round(at / BLOCK) % TILES;
        return DOTS * (k < 0 ? k + TILES : k);
      };
    this.soon(() => {
      const { gl } = this;
      this.bind(UNIT[which], this.maps[which]);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        slot(x),
        slot(z),
        DOTS,
        DOTS,
        gl.RED,
        gl.UNSIGNED_BYTE,
        data,
      );
    });
  }
  /** Which part of these maps counts: up to so many metres from a place, and how much, from 0 to 1. */
  look(x: number, z: number, half: number, strength: number) {
    this.around = [x, z, half, strength];
  }
  /** `turn` slides the clouds around the horizon, in radians. Their light is painted on, so it only suits a turn of about 1 or less. */
  setClouds({ width, height, data }: Pixels, turn: number) {
    const before = this.clouds;
    this.clouds = this.texture(this.gl.RGBA8, width, height, data, {
      mips: true,
      slant: 8,
      repeat: 1,
    });
    this.bind(UNIT.uClouds, this.clouds);
    if (before) this.gl.deleteTexture(before);
    this.turn = turn;
    this.stale = true;
    if (this.shaders.lake) this.settle(this.shaders.lake);
  }
  /** Coded distances to the shore on a grid that covers the whole lake. */
  setShore(columns: number, data: Uint8Array) {
    this.bind(
      UNIT.uFar,
      this.texture(this.gl.R8, columns, data.length / columns, data),
    );
  }
  /** What is painted on all cloth. */
  setCloth(picture: Pixels) {
    this.clothes = this.photo(picture);
  }
  /** A picture with the colors of a photo. The shader turns them into amounts of light: graphics cards have a format that does it, but Safari takes ten times as long to fill it. */
  photo({ width, height, data }: Pixels) {
    return this.texture(this.gl.RGBA8, width, height, data, {
      mips: true,
      slant: 8,
    });
  }

  /** Paints each kind of tree from every side onto one picture. */
  paintForest(crowns: Crown[], { width, height, data }: Pixels) {
    const { gl } = this,
      leaf = this.shaders.leaf!,
      wide = CELL * STRIP;
    this.bind(
      UNIT.uLeaves,
      this.texture(gl.RG8, width, height, data, { mips: true, slant: 4 }),
    );
    const drawing = new Drawing(gl),
      strip = this.texture(gl.RGBA8, wide, CELL),
      forest = this.texture(gl.RGBA8, CELL * SIDES, CELL * KINDS, null, {
        mips: true,
        slant: 4,
      }),
      from = gl.createFramebuffer(),
      to = gl.createFramebuffer(),
      nowhere = this.buffer(new Uint8Array(STRIP * TREE_BYTES));
    drawing.resize(wide, CELL);
    this.hold(from, strip);
    this.hold(to, forest);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT); // or the browser would send millions of zeros first
    leaf.use();
    gl.uniform1i(leaf.at("uAs"), AS.painting);
    this.state(false, true);
    crowns.forEach((crown, kind) => {
      const { corners, index, count, type } = this.loaded(crown),
        vao = this.treeCorners(index, corners, nowhere, 0);
      for (let side = 0; side < SIDES; side += STRIP) {
        // Empty parts are black and see-through. Dividing by the cover when a tree is drawn gives its edges their own color back.
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawing.frame);
        gl.viewport(0, 0, wide, CELL);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.bindVertexArray(vao);
        gl.uniform3f(leaf.at("uFrom"), side, crown.wide, 0);
        gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, STRIP);
        drawing.flatten(from);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
        gl.blitFramebuffer(
          0,
          0,
          wide,
          CELL,
          side * CELL,
          kind * CELL,
          (side + STRIP) * CELL,
          (kind + 1) * CELL,
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
      }
      gl.deleteVertexArray(vao);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(from);
    gl.deleteFramebuffer(to);
    gl.deleteTexture(strip);
    gl.deleteBuffer(nowhere);
    drawing.dispose();
    this.bind(SPARE, forest);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.forest = forest;
  }
  /** Paints the disc of the sky. */
  private paintDome() {
    const { gl, dome } = this,
      lake = this.shaders.lake!,
      drawing = new Drawing(gl);
    this.stale = false;
    drawing.resize(DOME, DOME);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawing.frame);
    gl.viewport(0, 0, DOME, DOME);
    this.state(false);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.state(true);
    lake.use();
    gl.uniform1f(lake.at("uPass"), VIEW.dome);
    this.whole();
    drawing.flatten(dome.frame);
    drawing.dispose();
    this.bind(UNIT.uSky, dome.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /**
   * Makes room for the picture, and for a smaller one of what the lake mirrors. The canvas is as large as the picture, and the browser stretches it to fill its place.
   * `sharpen` says by how much to make up for that. A canvas loses its picture when its size changes, so all this waits for the next one.
   */
  resize(
    picture: readonly [number, number],
    mirror: readonly [number, number],
    sharpen = 0,
  ) {
    this.sizes = [picture, mirror];
    this.sharpen = sharpen;
  }
  private sizes: [readonly [number, number], readonly [number, number]] | null =
    null;
  private sharpen = 0;
  private fit(
    [width, height]: readonly [number, number],
    [mirrorWide, mirrorHigh]: readonly [number, number],
  ) {
    const { gl, mirror, mirrored, trail, picture } = this,
      { canvas } = gl;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    picture.resize(width, height);
    const wide = Math.ceil(width / 2),
      high = Math.ceil(height / 2);
    if (trail.width !== wide || trail.height !== high) {
      for (const t of trail.textures) gl.deleteTexture(t);
      Object.assign(trail, { width: wide, height: high });
      trail.textures = [UNIT.uTrail, UNIT.uBreeze].map((unit, i) => {
        const t = this.texture(gl.RGBA8, wide, high);
        this.hold(trail.frame, t, i);
        this.bind(unit, t);
        return t;
      });
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    if (mirrorWide && mirror.resize(mirrorWide, mirrorHigh)) {
      gl.deleteTexture(mirrored.texture);
      mirrored.texture = this.texture(gl.RGBA8, mirrorWide, mirrorHigh, null, {
        mips: true,
        copies: 6,
      });
      this.hold(mirrored.frame, mirrored.texture);
      this.bind(UNIT.uMirror, mirrored.texture);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** What is drawn on `frame` from now on lands on `texture`. */
  private hold(frame: WebGLFramebuffer, texture: WebGLTexture, nth = 0) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + nth,
      gl.TEXTURE_2D,
      texture,
      0,
    );
  }

  // ---- Drawing

  /** Whether what comes next is blended over what is there, or stands in front of it. The edges of `leaves` cover only some of the dots that make up a pixel. */
  private state(blend: boolean, leaves = false) {
    const { gl } = this;
    if (blend) gl.enable(gl.BLEND);
    else gl.disable(gl.BLEND);
    if (leaves) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.depthMask(!blend);
  }
  private draw({ vao, count, type, copies }: Solid, many = count) {
    const { gl } = this;
    if (!many) return;
    gl.bindVertexArray(vao);
    gl.drawElementsInstanced(gl.TRIANGLES, many, type, 0, copies);
    this.calls++;
    this.triangles += (many / 3) * copies;
  }
  /** Finds the blocks that a view may see. */
  private survey(view: View) {
    const { inView, seen, squares } = this,
      x0 = cornerOf(0)[0] + BLOCK / 2,
      z0 = cornerOf(0)[1] + BLOCK / 2;
    inView.fill(0);
    this.many = 0;
    for (let j = 0; j < DOWN; j++)
      for (let i = 0; i < ACROSS; i++) {
        // Most of the lake is out of sight, so ask about squares of four by four first.
        if (i % 4 === 0) {
          const k = i / 4;
          if (j % 4 === 0)
            squares[k] = +view.sees(
              x0 + (i + 1.5) * BLOCK,
              MIDDLE,
              z0 + (j + 1.5) * BLOCK,
              RADIUS + 1.5 * Math.SQRT2 * BLOCK,
            );
          if (!squares[k]) {
            i += 3;
            continue;
          }
        }
        if (!view.sees(x0 + i * BLOCK, MIDDLE, z0 + j * BLOCK, RADIUS))
          continue;
        const n = j * ACROSS + i;
        inView[n] = 1;
        seen[this.many++] = n;
      }
  }
  /** Draws the parts of a large thing whose blocks are in view and not there up close. Those that follow each other go together. */
  private drawFar({ vao, type }: Solid, starts: Uint32Array) {
    const { gl, seen, close } = this,
      bytes = type === BY2 ? 2 : 4;
    let from = 0,
      to = 0;
    const draw = () => {
      if (to === from) return;
      gl.drawElementsInstanced(gl.TRIANGLES, to - from, type, from * bytes, 1);
      this.calls++;
      this.triangles += (to - from) / 3;
    };
    gl.bindVertexArray(vao);
    for (let k = 0; k < this.many; k++) {
      const n = seen[k];
      if (close[n] || starts[n] === starts[n + 1]) continue;
      if (starts[n] !== to) {
        draw();
        from = starts[n];
      }
      to = starts[n + 1];
    }
    draw();
  }
  /** The same for trees. */
  private drawWoods(leaf: Shader, { eye }: View, reach: number) {
    if (!this.woods) return;
    const { gl, seen, groves } = this,
      { places, starts, vaos } = this.woods,
      { corners, index, count, type } = this.loaded(this.card),
      far = (reach + RADIUS) ** 2,
      [x0, z0] = cornerOf(0);
    let from = 0,
      to = 0,
      shows = 0;
    const draw = () => {
      const many = starts[to] - starts[from];
      if (!many) return;
      let vao = vaos.get(from);
      if (!vao)
        vaos.set(
          from,
          (vao = this.treeCorners(index, corners, places, starts[from])),
        );
      if (shows < 1) gl.uniform1f(leaf.at("uShow"), shows);
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, many);
      if (shows < 1) gl.uniform1f(leaf.at("uShow"), 1);
      this.calls++;
      this.triangles += (many * count) / 3;
    };
    gl.uniform1i(leaf.at("uAs"), AS.card);
    for (let k = 0; k < this.many; k++) {
      const n = seen[k],
        show = groves[n];
      if (!show || starts[n] === starts[n + 1]) continue;
      const x = x0 + ((n % ACROSS) + 0.5) * BLOCK - eye[0],
        z = z0 + (((n / ACROSS) | 0) + 0.5) * BLOCK - eye[2];
      if (x * x + z * z >= far) continue;
      if (starts[n] !== starts[to] || show !== shows) {
        draw();
        from = n;
        shows = show;
      }
      to = n + 1;
    }
    draw();
  }
  /** A rectangle whose corners the shader makes up. */
  private whole(vao = this.bare) {
    const { gl } = this;
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.calls++;
    this.triangles += 2;
  }
  /** `pass` is 1 for what the lake mirrors, or one of VIEW for the lake itself. */
  private from(s: Shader, { here, eye }: View, pass = 0) {
    const { gl } = this;
    s.use();
    if (s.has("uClip")) gl.uniform4fv(s.at("uClip"), here);
    if (s.has("uEye")) gl.uniform3fv(s.at("uEye"), eye);
    if (s.has("uPass")) gl.uniform1f(s.at("uPass"), pass);
  }

  private drawSolids(s: Shader, list: Solid[], view: View, on: number) {
    const { gl, inView } = this,
      painted = s.has("uPicture"),
      boxed = s.has("uBox");
    let bound: WebGLTexture | null = null,
      one = false;
    this.from(s, view, +(on === ON.mirror));
    for (const x of list) {
      if (!(x.on & on) || !x.copies) continue;
      if (x.block !== undefined && !inView[x.block]) continue;
      const picture = x.picture ?? this.clothes,
        { oneSided = false } = x;
      if (painted && picture && picture !== bound)
        this.bind(UNIT.uPicture, (bound = picture));
      if (boxed && x.box) gl.uniform4fv(s.at("uBox"), x.box as number[]);
      if (one !== oneSided) {
        one = oneSided;
        if (one) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
      }
      if (x.starts) this.drawFar(x, x.starts);
      else
        this.draw(
          x,
          on === ON.screen ? undefined : x.ends?.[+(on === ON.mirror)],
        );
    }
    if (one) gl.disable(gl.CULL_FACE);
  }
  private drawTrees(view: View, on: number, reach: number) {
    const { gl } = this,
      own = on === ON.mirror ? this.mirrorer : null,
      leaf = own ?? this.shaders.leaf!;
    this.state(false, !own);
    this.from(leaf, view, +(on === ON.mirror));
    if (this.forest) this.bind(UNIT.uPicture, this.forest);
    for (const t of this.trees)
      if (t.on & on && t.copies) {
        gl.uniform1i(leaf.at("uAs"), t.as);
        this.draw(t);
      }
    this.drawWoods(leaf, view, reach);
    this.state(false);
  }

  /** How many rows of dots at the bottom of the picture show no sky, because the lake reaches farther than they look. */
  private skyless({ view, ahead, side, up }: Moment, high: number) {
    const [x, y, z] = view.eye,
      far = Math.min(
        x - WEST,
        WEST + ACROSS * BLOCK - x,
        z - NORTH,
        NORTH + DOWN * BLOCK - z,
      ),
      // The lowest way to look past the nearest end of the world, in the corner of the picture that is the farthest from its middle.
      lowest =
        (-Math.max(y, 0) / Math.max(far, 1)) *
        Math.hypot(1, Math.hypot(...side), Math.hypot(...up));
    if (up[1] < 0.01) return 0;
    const at = (lowest - ahead[1] - Math.abs(side[1])) / up[1];
    return clamp(Math.floor(((at + 1) / 2) * high) - 2, 0, high);
  }

  paint(m: Moment) {
    if (this.sizes) this.fit(...this.sizes);
    this.sizes = null;
    const { gl, shaders, mirror, trail, picture, rows, glass } = this,
      { sun, view, mirrored } = m,
      { width, height } = picture;
    // Those of the first picture are all there. The others may still be on their way.
    const { solid, lake, finish } = shaders as Record<ShaderName, Shader>;
    this.calls = this.triangles = 0;
    gl.clearColor(0, 0, 0, 0);
    if (this.stale) this.paintDome();
    this.state(false);
    if (shaders.shadow && m.shadows) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize / 2);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.survey(sun);
      this.drawSolids(shaders.shadow, this.solids, sun, ON.shadow);
    }
    if (shaders.shadow && (m.shadows || this.darkened > 0))
      this.darkened = Math.min(1, this.darkened + m.passed / DARKENS);
    // The sun's picture runs from -1 to 1, and the texture of it from 0 to 1.
    for (let i = 0; i < 12; i++)
      rows[i] = sun.rows[i] / 2 + (i % 4 === 3 ? 0.5 : 0);
    for (const s of this.changing) {
      if (
        !m.reflect &&
        (s === this.mirrorer || (s === this.simple && s !== solid))
      )
        continue;
      s.use();
      if (s.has("uTime")) gl.uniform1f(s.at("uTime"), m.time);
      if (s.has("uScreen"))
        gl.uniform4f(s.at("uScreen"), 1 / width, 1 / height, m.aspect, m.lens);
      if (s.has("uSunward")) {
        gl.uniform4fv(s.at("uSunward"), rows);
        gl.uniform1f(s.at("uEdge"), m.edge);
        gl.uniform1f(s.at("uTexel"), 1 / this.shadowSize);
        gl.uniform1f(s.at("uShaded"), this.darkened);
      }
      if (s.has("uNearBox"))
        gl.uniform4fv(s.at("uNearBox"), this.around as number[]);
      if (s.has("uGust")) {
        gl.uniform4fv(s.at("uGust"), m.gusts);
        gl.uniform2fv(s.at("uGustWay"), m.ways);
      }
    }
    finish.use();
    gl.uniform4fv(finish.at("uGlare"), m.glare as number[]);
    gl.uniform2f(finish.at("uGrade"), m.aspect, this.sharpen);

    if (mirrored && m.reflect) {
      this.below.set(mirrored.rows);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
      gl.viewport(0, 0, mirror.width, mirror.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.survey(mirrored);
      this.drawSolids(this.simple, this.solids, mirrored, ON.mirror);
      this.drawTrees(mirrored, ON.mirror, m.reach);
      mirror.flatten(this.mirrored.frame);
      this.bind(UNIT.uMirror, this.mirrored.texture!);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    if (shaders.surface) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, trail.frame);
      gl.viewport(0, 0, trail.width, trail.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.state(true);
      this.from(shaders.surface, view);
      for (const s of this.afloat)
        if (s.copies) {
          gl.uniform1i(shaders.surface.at("uKind"), s.kind);
          this.draw(s);
        }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.frame);
    gl.viewport(0, 0, width, height);
    this.state(false);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.survey(view);
    this.drawSolids(solid, this.solids, view, ON.screen);
    this.drawTrees(view, ON.screen, m.reach);
    // The sky fills what is left, and the lake lies over the ground it covers.
    this.state(true);
    this.from(lake, view, VIEW.sky);
    gl.uniform3fv(lake.at("uAhead"), m.ahead as number[]);
    gl.uniform3fv(lake.at("uSide"), m.side as number[]);
    gl.uniform3fv(lake.at("uUp"), m.up as number[]);
    const low = this.skyless(m, height);
    if (low < height) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, low, width, height - low);
      this.whole();
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.uniform1f(lake.at("uPass"), VIEW.lake);
    gl.uniform1f(lake.at("uMirrorOn"), mirrored ? 1 : 0);
    gl.uniform1f(lake.at("uStirred"), this.stirred);
    if (shaders.surface)
      this.stirred = Math.min(1, this.stirred + m.passed / STIRS);
    if (mirrored) {
      gl.uniform4fv(lake.at("uMirrored"), this.below);
      gl.uniform4fv(lake.at("uFollow"), m.follow as number[]);
    }
    this.whole();
    // The far sides of windows first, then the near ones.
    if (shaders.glass && glass.some((g) => g.copies)) {
      gl.enable(gl.CULL_FACE);
      for (const hidden of [gl.FRONT, gl.BACK]) {
        gl.cullFace(hidden);
        this.drawSolids(shaders.glass, glass, view, ON.screen);
      }
      gl.disable(gl.CULL_FACE);
    }
    if (shaders.spray && this.sprays.some((s) => s.copies)) {
      this.from(shaders.spray, view);
      for (const s of this.sprays) if (s.copies) this.draw(s);
    }
    picture.finish(finish, m.passed, m.glow ? shaders.glow : undefined);
  }
}
