/**
 * Puts everything on the graphics card and draws it, with the three shaders and without a scene graph: first the shadows around the boat, then what the
 * lake mirrors, then the screen.
 */
import type { Mesh } from "../scene/kit";
import { AS, CELL, KIND, KINDS, ON, SIDES, STRIP } from "./codes";
import type { Kindled } from "./kindle";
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
}

export interface Moment {
  time: number;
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
  /** The sun as a camera, how far to stand off a surface when asking whether it is in shadow, and whether to take a new picture of the shadows. */
  sun: View;
  edge: number;
  shadows: boolean;
  /** Where the glow of the sun is on the screen, and how strong. */
  glare: readonly number[];
  /** x, z, radius and strength of the pointer's gusts, and their directions. */
  gusts: Float32Array;
  ways: Float32Array;
}

/** [location in the shader, how many numbers, their type, whether they are shares of 1, the first byte] */
type Slot = readonly [
  at: number,
  size: number,
  type: number,
  share: boolean,
  from: number,
];
/** A buffer, how its bytes are used, how many belong together, where to begin, and whether they are for a whole copy and not for one corner. */
type Part = [
  buffer: WebGLBuffer,
  slots: Slot[],
  bytes: number,
  from: number,
  each: boolean,
];
const FLOAT = 0x1406,
  SHORT = 0x1402,
  BITS = 0x1401,
  BY2 = 0x1403,
  BY4 = 0x1405;
const CORNER: Slot[] = [
  [0, 3, FLOAT, false, 0],
  [1, 4, SHORT, true, 12],
  [2, 4, BITS, true, 20],
  [3, 2, FLOAT, false, 24],
];
// Each shader has a single layout, because Safari prepares it again for every other one.
/** Bytes for one copy of something solid: three rows that place it, three groups of joints, and four colors. Things only use the first color, and gulls move their wings with the first joints. */
export const PLACED = 112;
const PLACE: Slot[] = [
  [4, 4, FLOAT, false, 0],
  [5, 4, FLOAT, false, 16],
  [6, 4, FLOAT, false, 32],
  [7, 4, FLOAT, false, 48],
  [8, 4, FLOAT, false, 64],
  [9, 4, FLOAT, false, 80],
  [10, 4, BITS, true, 96],
  [11, 4, BITS, true, 100],
  [12, 4, BITS, true, 104],
  [13, 4, BITS, true, 108],
];
/** Bytes that place one tree, and one corner of what lies on the lake or flies over it. The shaders say what they mean. */
export const TREE_BYTES = 36,
  AFLOAT_BYTES = 40;
const LEAF: Slot[] = [
    [0, 3, FLOAT, false, 0],
    [1, 2, FLOAT, false, 12],
    [2, 4, BITS, true, 20],
  ],
  TREE: Slot[] = [
    [3, 4, FLOAT, false, 0],
    [4, 4, FLOAT, false, 16],
    [5, 1, FLOAT, false, 32],
  ];
const AFLOAT: Slot[] = [
  [0, 3, FLOAT, false, 0],
  [1, 3, FLOAT, false, 12],
  [2, 4, FLOAT, false, 24],
];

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
class Shader {
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
  ) {}
  use() {
    this.gl.useProgram(this.program);
  }
  /** Asks for all places at once. */
  find(names: string) {
    for (const name of names.split(" ")) this.at(name);
  }
  /** Without asking. */
  known(name: string) {
    return this.places.get(name) ?? null;
  }
  at(name: string) {
    let p = this.places.get(name);
    if (p === undefined)
      this.places.set(
        name,
        (p = this.gl.getUniformLocation(this.program, name)),
      );
    return p;
  }
}

/** Colors, one byte each for red, green, blue and opacity, or for only the first one or two of them. The lowest row comes first, because graphics cards count rows from the bottom. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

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
  } as const,
  SPARE = 9;
interface Finish {
  /** Keep smaller copies too, for when it is far away. */ mips?: boolean;
  /** How well it holds up when seen from the side. */ slant?: number;
  /** Whether it repeats sideways, 1, and also up and down, 3. */ repeat?: number;
}

export class Painter {
  readonly gl: WebGL2RenderingContext;
  /** For counting. */
  calls = 0;
  triangles = 0;
  private readonly solids: Solid[] = [];
  /** What can be seen through, drawn over the lake. */
  private readonly glass: Solid[] = [];
  /** Trees on cards, and the few drawn whole. */
  private readonly trees: (Solid & { as: number })[] = [];
  /** What lies on the lake or flies over it, by its KIND. */
  private readonly afloat: (Solid & { kind: number })[] = [];
  private solid!: Shader;
  private leaf!: Shader;
  private lake!: Shader;
  private readonly smooth: EXT_texture_filter_anisotropic | null;
  private readonly half: number;
  /** For what the shader draws by itself, from nothing but zeros. */
  private bare: WebGLVertexArrayObject | null = null;
  /** Places something once, where it was drawn. Like every buffer of copies it has room for two at least, because for a single one Safari prepares the shader again. */
  private readonly still: WebGLBuffer;
  private readonly shadow: {
    frame: WebGLFramebuffer;
    texture: WebGLTexture;
    none: WebGLTexture;
  };
  private readonly mirror: {
    frame: WebGLFramebuffer;
    texture: WebGLTexture | null;
    depth: WebGLRenderbuffer;
    width: number;
    height: number;
  };
  private readonly rows = new Float32Array(12);
  private forest: WebGLTexture | null = null;
  private clothes: WebGLTexture | null = null;
  private near: readonly number[] = [0, 0, 1, 1];
  private far: readonly number[] = [0, 0, 1, 1];
  private turn = 0;

  /** What is still to be sent. Safari stops the page when a lot goes to a graphics card that is busy with shaders, so there it is kept until the page has nothing else to do. */
  private later: (() => void)[] | null = navigator.vendor.startsWith("Apple")
    ? []
    : null;

  /** Things can be put on the graphics card at once, but nothing can be drawn before `begin` was called for every shader. `shadowSize` is the width in pixels of the picture of shadows, which is half as high. */
  constructor(
    private readonly kindled: Kindled,
    private readonly shadowSize: number,
  ) {
    const gl = (this.gl = kindled.gl);
    this.half =
      gl.getExtension("EXT_color_buffer_float") ||
      gl.getExtension("EXT_color_buffer_half_float")
        ? gl.RGBA16F
        : gl.RGBA8;
    this.smooth = gl.getExtension("EXT_texture_filter_anisotropic");
    gl.disable(gl.DITHER);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const still = new Float32Array((2 * PLACED) / 4);
    still[0] = still[5] = still[10] = 1;
    new Uint8Array(still.buffer).fill(255, 96, 100);
    this.still = this.buffer(still);
    // Until the real ones arrive, every unit holds a single black dot.
    for (const unit of Object.values(UNIT))
      if (unit !== UNIT.uShadow) this.bind(unit, this.texture(gl.RGBA8, 1, 1));

    const shadow = (width: number, height: number) => {
      const t = gl.createTexture();
      this.bind(UNIT.uShadow, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height);
      for (const [name, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
        [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
      ])
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      return t;
    };
    const none = shadow(1, 1),
      texture = shadow(shadowSize, shadowSize / 2),
      frame = gl.createFramebuffer(),
      unseen = gl.createRenderbuffer();
    this.shadow = { frame, texture, none };
    // Nobody looks at its colors, but with some it is the same kind of picture as the lake's mirror, and the graphics card need not prepare the shader again for it.
    gl.bindRenderbuffer(gl.RENDERBUFFER, unseen);
    gl.renderbufferStorage(
      gl.RENDERBUFFER,
      this.half,
      shadowSize,
      shadowSize / 2,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      unseen,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.mirror = {
      frame: gl.createFramebuffer(),
      texture: null,
      depth: gl.createRenderbuffer(),
      width: 0,
      height: 0,
    };
  }

  /**
   * Call with the numbers of the shaders that are ready. Graphics cards finish a shader only when it is first drawn with, once more for every way to blend
   * and every kind of picture to draw on. So this draws a dot in each of those ways, and the first real picture need not wait for any of it.
   */
  begin(some: number[]) {
    const { gl } = this,
      all = "uClip uEye uTime uPass uScreen uGlare uNoise uPicture",
      lit = "uSunward uEdge uTexel uShade uShadow",
      blown = "uGust uGustWay",
      names = [
        ` ${lit} uBox`,
        ` ${blown} uAs uFrom uLeaves`,
        ` ${lit} ${blown} uKind uFarBox uNearBox uAhead uSide uUp uTurn uMirrorOn uClouds uNear uFar uMirror`,
      ];
    // Every question makes Safari wait until the graphics card has done all it was told before, so they all come before the first dot.
    const shaders = some.map((n) => {
      const s = new Shader(gl, this.kindled.programs[n]);
      s.find(all + names[n]);
      return s;
    });
    some.forEach((n, i) => this.warm(n, shaders[i]));
  }
  private warm(n: number, s: Shader) {
    const { gl, mirror, later } = this;
    this.later = null;
    s.use();
    for (const [name, unit] of Object.entries(UNIT)) {
      const at = s.known(name);
      if (at) gl.uniform1i(at, unit);
    }
    const zeros = this.buffer(new Uint8Array(4 * AFLOAT_BYTES)),
      places = this.buffer(new Uint8Array(2 * PLACED)),
      index = this.buffer(new Uint16Array(3), gl.ELEMENT_ARRAY_BUFFER);
    if (!mirror.width) this.resize(4, 4);
    const dot = (
      vao: WebGLVertexArrayObject,
      frame: WebGLFramebuffer | null,
      blend = false,
      leaves = false,
    ) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      this.state(blend, leaves);
      this.draw({ vao, count: 3, type: BY2, copies: 1, on: 0 });
    };
    if (n === 0) {
      const vao = this.arrange(
        index,
        [zeros, CORNER, 32, 0, false],
        [places, PLACE, PLACED, 0, true],
      );
      dot(vao, mirror.frame);
      dot(vao, null);
      dot(vao, null, true);
      this.solid = s;
    } else if (n === 1) {
      const vao = this.arrange(
        index,
        [zeros, LEAF, 24, 0, false],
        [places, TREE, TREE_BYTES, 0, true],
      );
      dot(vao, mirror.frame);
      dot(vao, null, false, true);
      this.leaf = s;
    } else {
      this.bare = this.arrange(null, [zeros, AFLOAT, AFLOAT_BYTES, 0, false]);
      this.lake = s;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.state(true);
      this.simple(KIND.sky);
      gl.uniform4fv(s.at("uNearBox"), this.near as number[]);
      gl.uniform4fv(s.at("uFarBox"), this.far as number[]);
      gl.uniform1f(s.at("uTurn"), this.turn);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.later = later;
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
    for (const [buffer, slots, bytes, from, each] of parts) {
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
    if (!k)
      this.known.set(
        corners,
        (k = {
          corners: this.buffer(corners),
          index: this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER),
          count: index.length,
          type: index.BYTES_PER_ELEMENT === 2 ? BY2 : BY4,
        }),
      );
    return k;
  }

  /** Sends shapes to the graphics card ahead of time. */
  keep(
    ...meshes: { corners: ArrayBuffer; index: Uint16Array | Uint32Array }[]
  ) {
    for (const m of meshes) this.loaded(m);
  }

  /**
   * Something solid that shows in some places (ON). `places` holds PLACED bytes for each copy, of which `first` is the first one of this thing; without them it just stands where it is.
   */
  add(
    mesh: Mesh,
    on: number,
    {
      places,
      first = 0,
      glass,
      copies = places ? 0 : 1,
      ...more
    }: {
      places?: Live;
      first?: number;
      glass?: boolean;
      copies?: number;
      picture?: WebGLTexture;
      box?: readonly number[];
      oneSided?: boolean;
    } = {},
  ): Solid {
    const { corners, index, count, type } = this.loaded(mesh),
      s: Solid = {
        vao: this.arrange(
          index,
          [corners, CORNER, 32, 0, false],
          [places?.buffer ?? this.still, PLACE, PLACED, first * PLACED, true],
        ),
        count,
        type,
        copies,
        on,
        ...more,
      };
    (glass ? this.glass : this.solids).push(s);
    return s;
  }

  /** Something solid that changes its shape all the time, with corners as in a Mesh. */
  addLive(corners: Live, index: Uint16Array, on: number): Solid {
    const s: Solid = {
      vao: this.arrange(
        this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER),
        [corners.buffer, CORNER, 32, 0, false],
        [this.still, PLACE, PLACED, 0, true],
      ),
      count: index.length,
      type: BY2,
      copies: 1,
      on,
    };
    this.solids.push(s);
    return s;
  }

  /** Trees of one kind, drawn whole, or without a crown any trees on cards. */
  addTrees(places: Live, first: number, crown?: Crown): Solid {
    const card = new Float32Array(24);
    [-1, 0, 1, 0, 1, 1, -1, 1].forEach((v, i) => {
      card[6 * (i >> 1) + (i & 1)] = v;
    });
    const { corners, index, count, type } = this.loaded(
        crown ?? {
          corners: card.buffer,
          index: new Uint16Array([0, 1, 2, 0, 2, 3]),
        },
      ),
      s = {
        vao: this.arrange(
          index,
          [corners, LEAF, 24, 0, false],
          [places.buffer, TREE, TREE_BYTES, first * TREE_BYTES, true],
        ),
        count,
        type,
        copies: 0,
        on: crown ? ON.screen : ON.screen | ON.mirror,
        as: crown ? AS.whole : AS.card,
      };
    this.trees.push(s);
    return s;
  }

  /** Wakes, foam or spray, with AFLOAT_BYTES for each corner. */
  addAfloat(kind: number, corners: Live, index: Uint16Array): Solid {
    const s = {
      vao: this.arrange(this.buffer(index, this.gl.ELEMENT_ARRAY_BUFFER), [
        corners.buffer,
        AFLOAT,
        AFLOAT_BYTES,
        0,
        false,
      ]),
      count: index.length,
      type: BY2,
      copies: 1,
      on: ON.screen,
      kind,
    };
    this.afloat.push(s);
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
    { mips = false, slant = 1, repeat = 0 }: Finish = {},
  ) {
    const { gl, smooth } = this,
      t = gl.createTexture(),
      format = kind === gl.R8 ? gl.RED : kind === gl.RG8 ? gl.RG : gl.RGBA,
      fill = () => {
        this.bind(SPARE, t);
        gl.texStorage2D(
          gl.TEXTURE_2D,
          mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1,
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

  /** Soft blobs and ripples that repeat. */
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
  /** The heights below which the shore hides the sun. */
  setShade({ width, height, data }: Pixels) {
    this.bind(UNIT.uShade, this.texture(this.gl.R8, width, height, data));
  }
  /** `turn` slides the clouds around the horizon, in radians. Their light is painted on, so it only suits a turn of about 1 or less. */
  setClouds({ width, height, data }: Pixels, turn: number) {
    this.bind(
      UNIT.uClouds,
      this.texture(this.gl.RGBA8, width, height, data, {
        mips: true,
        slant: 8,
        repeat: 1,
      }),
    );
    this.turn = turn;
    if (this.lake) {
      this.lake.use();
      this.gl.uniform1f(this.lake.at("uTurn"), turn);
    }
  }
  /** Distances to the shore, around the bay and farther out. */
  setShore(near: Shoreline, far: Shoreline) {
    const { gl } = this;
    this.near = near.area;
    this.far = far.area;
    for (const [unit, { columns, data }] of [
      [UNIT.uNear, near],
      [UNIT.uFar, far],
    ] as const)
      this.bind(
        unit,
        this.texture(gl.R8, columns, data.length / columns, data),
      );
    if (this.lake) {
      this.lake.use();
      gl.uniform4fv(this.lake.at("uNearBox"), near.area as number[]);
      gl.uniform4fv(this.lake.at("uFarBox"), far.area as number[]);
    }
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

  /** Paint each kind of tree from every side onto one picture, at double size first so its edges are smooth, and first on the same kind of picture as the lake's mirror, for which the shader is ready. */
  paintForest(crowns: Crown[], { width, height, data }: Pixels) {
    const { gl, leaf } = this,
      wide = CELL * 2 * STRIP,
      high = CELL * 2;
    this.bind(
      UNIT.uLeaves,
      this.texture(gl.RG8, width, height, data, { mips: true, slant: 4 }),
    );
    const big = this.texture(this.half, wide, high),
      forest = this.texture(gl.RGBA8, CELL * SIDES, CELL * KINDS, null, {
        mips: true,
        slant: 4,
      }),
      depth = gl.createRenderbuffer(),
      from = gl.createFramebuffer(),
      to = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, wide, high);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      big,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      depth,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      forest,
      0,
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT); // or the browser would send millions of zeros first
    const nowhere = this.buffer(new Uint8Array(STRIP * TREE_BYTES));
    leaf.use();
    gl.uniform1i(leaf.at("uAs"), AS.painting);
    this.state(false);
    gl.viewport(0, 0, wide, high);
    crowns.forEach((crown, kind) => {
      const { corners, index, count, type } = this.loaded(crown),
        vao = this.arrange(
          index,
          [corners, LEAF, 24, 0, false],
          [nowhere, TREE, TREE_BYTES, 0, true],
        );
      for (let side = 0; side < SIDES; side += STRIP) {
        // Empty parts are black and see-through. Dividing by the cover when a tree is drawn gives its edges their own color back.
        gl.bindFramebuffer(gl.FRAMEBUFFER, from);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.bindVertexArray(vao);
        gl.uniform3f(leaf.at("uFrom"), side, crown.wide, 0);
        gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, STRIP);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
        gl.blitFramebuffer(
          0,
          0,
          wide,
          high,
          side * CELL,
          kind * CELL,
          (side + STRIP) * CELL,
          (kind + 1) * CELL,
          gl.COLOR_BUFFER_BIT,
          gl.LINEAR,
        );
      }
      gl.deleteVertexArray(vao);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(from);
    gl.deleteFramebuffer(to);
    gl.deleteTexture(big);
    gl.deleteRenderbuffer(depth);
    gl.deleteBuffer(nowhere);
    this.bind(SPARE, forest);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.forest = forest;
  }

  /** Makes room for the picture of what the lake mirrors. */
  resize(width: number, height: number) {
    const { gl, mirror } = this;
    if (mirror.width === width && mirror.height === height) return;
    gl.deleteTexture(mirror.texture);
    mirror.width = width;
    mirror.height = height;
    const t = (mirror.texture = this.texture(this.half, width, height));
    this.bind(UNIT.uMirror, t);
    gl.bindRenderbuffer(gl.RENDERBUFFER, mirror.depth);
    gl.renderbufferStorage(
      gl.RENDERBUFFER,
      gl.DEPTH_COMPONENT24,
      width,
      height,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      t,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      mirror.depth,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
  private draw({ vao, count, type, copies }: Solid) {
    const { gl } = this;
    gl.bindVertexArray(vao);
    gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, copies);
    this.calls++;
    this.triangles += (count / 3) * copies;
  }
  /** What the shader knows by itself. */
  private simple(kind: number) {
    const { gl } = this;
    gl.uniform1i(this.lake.at("uKind"), kind);
    gl.bindVertexArray(this.bare);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.calls++;
    this.triangles += 2;
  }
  /** `pass`: 0 for the screen, 1 for the lake's mirror and 2 for the shadows. */
  private look(s: Shader, { rows, eye }: View, pass: number) {
    const { gl } = this;
    s.use();
    gl.uniform4fv(s.at("uClip"), rows);
    gl.uniform3fv(s.at("uEye"), eye);
    gl.uniform1f(s.at("uPass"), pass);
  }

  private drawSolids(list: Solid[], view: View, pass: number, on: number) {
    const { gl, solid } = this;
    let bound: WebGLTexture | null = null,
      one = false;
    this.look(solid, view, pass);
    for (const s of list) {
      if (!(s.on & on) || !s.copies) continue;
      const picture = s.picture ?? this.clothes,
        { oneSided = false } = s;
      if (picture && picture !== bound)
        this.bind(UNIT.uPicture, (bound = picture));
      if (s.box) gl.uniform4fv(solid.at("uBox"), s.box as number[]);
      if (one !== oneSided) {
        one = oneSided;
        if (one) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
      }
      this.draw(s);
    }
    if (one) gl.disable(gl.CULL_FACE);
  }
  private drawTrees(view: View, pass: number, on: number) {
    const { gl, leaf } = this;
    if (!this.trees.some((t) => t.on & on && t.copies)) return;
    this.look(leaf, view, pass);
    if (this.forest) this.bind(UNIT.uPicture, this.forest);
    for (const t of this.trees)
      if (t.on & on && t.copies) {
        gl.uniform1i(leaf.at("uAs"), t.as);
        this.draw(t);
      }
  }

  paint(m: Moment) {
    const { gl, solid, leaf, lake, shadow, mirror, rows, glass, afloat } = this,
      { sun, view, mirrored } = m,
      { width, height } = gl.canvas;
    this.calls = this.triangles = 0;
    // The sun's picture runs from -1 to 1, and the texture of it from 0 to 1.
    for (let i = 0; i < 12; i++)
      rows[i] = sun.rows[i] / 2 + (i % 4 === 3 ? 0.5 : 0);
    for (const s of [solid, leaf, lake]) {
      s.use();
      gl.uniform1f(s.at("uTime"), m.time);
      gl.uniform4f(s.at("uScreen"), 1 / width, 1 / height, m.aspect, m.lens);
      gl.uniform3fv(s.at("uGlare"), m.glare as number[]);
      if (s !== leaf) {
        gl.uniform4fv(s.at("uSunward"), rows);
        gl.uniform1f(s.at("uEdge"), m.edge);
        gl.uniform1f(s.at("uTexel"), 1 / this.shadowSize);
      }
      if (s !== solid) {
        gl.uniform4fv(s.at("uGust"), m.gusts);
        gl.uniform2fv(s.at("uGustWay"), m.ways);
      }
    }

    if (m.shadows) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.frame);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize / 2);
      this.state(false);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.bind(UNIT.uShadow, shadow.none);
      this.drawSolids(this.solids, sun, 2, ON.shadow);
      this.bind(UNIT.uShadow, shadow.texture);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    }
    if (mirrored) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
      gl.viewport(0, 0, mirror.width, mirror.height);
      this.state(false);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.drawSolids(this.solids, mirrored, 1, ON.mirror);
      this.drawTrees(mirrored, 1, ON.mirror);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    this.state(false);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.drawSolids(this.solids, view, 0, ON.screen);
    this.state(false, true);
    this.drawTrees(view, 0, ON.screen);
    // The sky fills what is left, and the lake lies over the ground it covers.
    this.state(true);
    this.look(lake, view, 0);
    gl.uniform1f(lake.at("uMirrorOn"), mirrored ? 1 : 0);
    gl.uniform3fv(lake.at("uAhead"), m.ahead as number[]);
    gl.uniform3fv(lake.at("uSide"), m.side as number[]);
    gl.uniform3fv(lake.at("uUp"), m.up as number[]);
    this.simple(KIND.sky);
    this.simple(KIND.water);
    const floating = (spray: boolean) => {
      for (const s of afloat)
        if (s.copies && (s.kind === KIND.spray) === spray) {
          gl.uniform1i(lake.at("uKind"), s.kind);
          this.draw(s);
        }
    };
    floating(false);
    // The far sides of windows first, then the near ones.
    if (glass.some((g) => g.copies)) {
      gl.enable(gl.CULL_FACE);
      for (const hidden of [gl.FRONT, gl.BACK]) {
        gl.cullFace(hidden);
        this.drawSolids(glass, view, 0, ON.screen);
      }
      gl.disable(gl.CULL_FACE);
      lake.use();
    }
    floating(true);
  }
}

/** Coded distances to the shore, on a grid. */
interface Shoreline {
  area: readonly number[];
  columns: number;
  data: Uint8Array;
}
