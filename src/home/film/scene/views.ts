/** What else has to be seen for a picture: the scene upside down from below the lake, which the lake mirrors, the boat from where the sun is, which tells what lies in shadow, and the glow of the sun itself. */
import { SUN } from "../draw/sun";
import { View } from "../draw/view";
import { Camera, Vector3 } from "./math";

/** Anything that moves on the lake. */
interface Mover {
  x: number;
  z: number;
  /** The way ahead, and how many metres it goes in a second. */
  fx: number;
  fz: number;
  speed: number;
  length: number;
}
/** The last picture of what the lake mirrors serves again while nothing in it has moved by more than this many of its pixels, and while the camera looks at nearly the same part of the world. */
const NEWS = 2,
  TURNED = Math.cos(0.006);

/** Sees the scene from below the lake. */
export class Mirror {
  readonly view = new View();
  /** Where the boat is that the camera follows, and how far it has come since the last picture. */
  readonly follow = [0, 0, 0, 0];
  private readonly eye = new Camera();
  /** The camera and that boat when the last picture was taken, and how many times it has served again. */
  private readonly from = new Vector3(1e9, 0, 0);
  private readonly way = new Vector3();
  private lead: Mover | null = null;
  private x = 0;
  private z = 0;
  private again = 0;
  private age = 0;
  private fov = 0;

  /**
   * The lake accounts for the motion of the camera and the boat it follows. Reuse a reflection
   * for up to `frames` pictures, unless the camera or something else has moved too far since.
   * `seconds` of the film went by since the last call, and a metre takes `scale` pixels one metre away.
   */
  renew(
    camera: Camera,
    lead: Mover,
    all: readonly Mover[],
    seconds: number,
    scale: number,
    frames: number,
    force: boolean,
  ) {
    const { from, way, follow } = this,
      { position: at, ahead } = camera;
    this.age += seconds;
    follow[0] = lead.x;
    follow[1] = lead.z;
    if (
      force ||
      this.again + 1 >= frames ||
      lead !== this.lead ||
      lead.length > 14 || // the lake only knows about the middle of it
      Math.abs(camera.fov - this.fov) > this.fov * 0.01 ||
      ahead.dot(way) < TURNED ||
      from.distanceTo(at) > Math.max(1, 0.04 * at.y) || // seen from high above, all that the lake mirrors is far away
      this.stirs(at, lead, all, this.age * scale)
    ) {
      from.copy(at);
      way.copy(ahead);
      this.fov = camera.fov;
      this.lead = lead;
      this.x = lead.x;
      this.z = lead.z;
      this.age = this.again = follow[2] = follow[3] = 0;
      return true;
    }
    this.again++;
    follow[2] = lead.x - this.x;
    follow[3] = lead.z - this.z;
    return false;
  }

  /** Whether any other boat in sight has moved so much that it would show. */
  private stirs(
    at: Vector3,
    lead: Mover,
    all: readonly Mover[],
    scale: number,
  ) {
    for (const c of all) {
      if (c === lead || c.speed < 1) continue;
      const far = (c.speed * scale) / NEWS;
      if (
        (c.x - at.x) ** 2 + (c.z - at.z) ** 2 + at.y ** 2 < far * far &&
        this.view.sees(c.x, 1, c.z, c.length / 2 + 2)
      )
        return true;
    }
    return false;
  }

  look({ position: at, yaw, pitch, fov, aspect, near }: Camera) {
    const { eye, view } = this;
    eye.position.set(at.x, -at.y, at.z);
    Object.assign(eye, { yaw, pitch: -pitch, fov, aspect, near });
    eye.update();
    view.set(eye.clip.elements, at.x, -at.y, at.z);
    // Whatever is all under water is left out. The shader presses the lower part of everything else flat onto the water: cutting it off there took as long as drawing all the rest.
    view.edges.set([0, 1, 0, 0], 16);
    return view;
  }
}

/** Metres from the middle of the picture of shadows to the sun's camera, to the nearest thing it sees, and to the farthest. */
const BACK = 420,
  NEAR = 20,
  FAR = 900;
const side = new Vector3(SUN[2], 0, -SUN[0]).normalize(),
  up = new Vector3(...SUN).cross(side);

/** Sees what the sun lights, around one place. */
export class Sunlight {
  readonly view = new View();
  /** How far to stand off a surface when asking whether it lies in shadow, in metres. */
  edge = 0;
  private x = NaN;
  private y = NaN;
  private reach = 0;

  /** `reach` metres to both sides, and half of that up and down, in a picture `width` pixels wide. Returns whether the picture has to be taken again. */
  look(x: number, y: number, z: number, reach: number, width: number) {
    // Move in steps of one pixel, so the edges of shadows don't crawl.
    const step = (2 * reach) / width,
      a = Math.round((x * side.x + z * side.z) / step) * step,
      b = Math.round((x * up.x + y * up.y + z * up.z) / step) * step;
    if (a === this.x && b === this.y && reach === this.reach) return false;
    this.x = a;
    this.y = b;
    this.reach = reach;
    this.edge = step * 0.9;
    const far = SUN[0] * x + SUN[1] * y + SUN[2] * z,
      high = reach / 2,
      deep = FAR - NEAR;
    this.view.set(
      [
        side.x / reach,
        up.x / high,
        (-2 * SUN[0]) / deep,
        0,
        side.y / reach,
        up.y / high,
        (-2 * SUN[1]) / deep,
        0,
        side.z / reach,
        up.z / high,
        (-2 * SUN[2]) / deep,
        0,
        -a / reach,
        -b / high,
        (2 * (BACK + far) - FAR - NEAR) / deep,
        1,
      ],
      x + SUN[0] * BACK,
      y + SUN[1] * BACK,
      z + SUN[2] * BACK,
    );
    return true;
  }
}

/** How much brighter an eye sees everything once it is used to the shade under the trees. */
const USED_TO_SHADE = 2;
/** What a low sun does to an eye or a lens: it spreads a glow across it. Under the trees, out of the sun's reach, the eye gets used to the dark. */
export class Glare {
  /** Where the sun is in the picture, from -1 to 1 across and up, how strong the glow is, and how many times as bright as in the open everything is shown. */
  readonly now = [0, 0, 0, 1];
  private readonly v = new Vector3();

  /**
   * `clear`: metres between the camera and the shore's evening shadow below it. The sun is behind the trees when that is less than nothing, and all of it shows from 6 metres up.
   * `inland`: metres to the shore, less than nothing over the lake. From there the open sky is in sight, so nothing seems dark.
   */
  update(camera: Camera, clear: number, inland: number, dt: number) {
    const { now, v } = this,
      ahead = v.set(...SUN).dot(camera.ahead);
    camera.see(v.multiplyScalar(1000).add(camera.position));
    now[0] = v.x;
    now[1] = v.y;
    const want =
      ahead > 0.05
        ? Math.min(1, Math.max(0, clear / 6)) *
          Math.min(1, Math.max(0, 1.9 - Math.max(Math.abs(v.x), Math.abs(v.y))))
        : 0;
    now[2] += (want - now[2]) * Math.min(1, dt * 5);
    const shade =
      Math.min(1, Math.max(0, -clear / 5)) *
      Math.min(1, Math.max(0, inland / 12));
    now[3] += (1 + (USED_TO_SHADE - 1) * shade - now[3]) * Math.min(1, dt);
  }
}
