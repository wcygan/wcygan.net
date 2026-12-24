/** What else has to be seen for a picture: the scene upside down from below the lake, which the lake mirrors, the boat from where the sun is, which tells what lies in shadow, and the glow of the sun itself. */
import { SUN } from "../draw/light";
import { View } from "../draw/view";
import { Camera, Vector3 } from "./math";

/** Sees the scene from below the lake, cut off at the waterline. */
export class Mirror {
  readonly view = new View();
  private readonly eye = new Camera();
  private readonly v = new Vector3();

  look({ position: at, yaw, pitch, fov, aspect, near }: Camera) {
    const { eye, v } = this;
    eye.position.set(at.x, -at.y, at.z);
    Object.assign(eye, { yaw, pitch: -pitch, fov, aspect, near });
    eye.update();
    // Tilt the nearest plane that is drawn until it lies on the lake (Eric Lengyel, "Oblique view frustum depth projection and clipping").
    const {
        projection: { elements: m },
        inverse: { elements: e },
      } = eye,
      x = e[4],
      y = e[5],
      z = e[6],
      w = -v
        .set(0, 0.02, 0)
        .applyMatrix4(eye.inverse)
        .dot(eye.up.set(x, y, z));
    const k =
      2 /
      ((x * (Math.sign(x) + m[8])) / m[0] +
        (y * (Math.sign(y) + m[9])) / m[5] -
        z +
        (w * (1 + m[10])) / m[14]);
    m[2] = x * k;
    m[6] = y * k;
    m[10] = z * k + 1;
    m[14] = w * k;
    return this.view.set(
      eye.clip.multiplyMatrices(eye.projection, eye.inverse).elements,
      at.x,
      -at.y,
      at.z,
    );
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

/** The glow a low sun spreads across an eye or a lens. */
export class Glare {
  /** Where the sun is in the picture, from -1 to 1 across and up, and how strong the glow is. */
  readonly now = [0, 0, 0];
  private readonly v = new Vector3();

  /** `clear`: metres between the camera and the shore's evening shadow below it. The sun is behind the trees when that is less than nothing, and all of it shows from 6 metres up. */
  update(camera: Camera, clear: number, dt: number) {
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
  }
}
