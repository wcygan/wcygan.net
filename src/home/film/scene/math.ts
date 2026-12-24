/** The part of three.js that the scene uses, which is its math, and a camera. Nothing here draws. */
import { Euler } from "three/src/math/Euler.js";
import { Matrix4 } from "three/src/math/Matrix4.js";
import { Quaternion } from "three/src/math/Quaternion.js";
import { Vector3 } from "three/src/math/Vector3.js";

export { Euler, Matrix4, Quaternion, Vector3 };

/** Something that others can ride on: a boat, a float, or a group of boats at anchor. */
export interface Carrier {
  matrixWorld: Matrix4;
}

const ONE = new Vector3(1, 1, 1);

/** A camera that never leans to a side: `yaw` 0 looks north (-z), and `pitch` looks up. In radians, but `fov`, the height of its picture, is in degrees. */
export class Camera implements Carrier {
  readonly position = new Vector3();
  yaw = 0;
  pitch = 0;
  fov = 38;
  aspect = 1;
  near = 0.5;
  /** The way it looks, and the ways to the right and up in its picture. */
  readonly ahead = new Vector3(0, 0, -1);
  readonly right = new Vector3(1, 0, 0);
  readonly up = new Vector3(0, 1, 0);
  readonly matrixWorld = new Matrix4();
  /** From the world into the camera's own space, from there into the picture, and both at once. */
  readonly inverse = new Matrix4();
  readonly projection = new Matrix4();
  readonly clip = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  /** How much the lens magnifies: half the height of the picture shows something 1 / lens metres high at a distance of 1 metre. */
  get lens() {
    return 1 / Math.tan((this.fov * Math.PI) / 360);
  }

  /** Call after any change. */
  update(far = 9000) {
    const {
        matrixWorld,
        projection: { elements: p },
        lens,
        near,
      } = this,
      { elements: m } = matrixWorld.compose(
        this.position,
        this.q.setFromEuler(this.e.set(this.pitch, this.yaw, 0, "YXZ")),
        ONE,
      );
    this.inverse.copy(matrixWorld).invert();
    this.right.set(m[0], m[1], m[2]);
    this.up.set(m[4], m[5], m[6]);
    this.ahead.set(-m[8], -m[9], -m[10]);
    p.fill(0);
    p[0] = lens / this.aspect;
    p[5] = lens;
    p[10] = -(far + near) / (far - near);
    p[11] = -1;
    p[14] = (-2 * far * near) / (far - near);
    this.clip.multiplyMatrices(this.projection, this.inverse);
  }
  lookAt(x: number, y: number, z: number) {
    const { position: p } = this;
    this.yaw = Math.atan2(p.x - x, p.z - z);
    this.pitch = Math.atan2(y - p.y, Math.hypot(p.x - x, p.z - z));
  }
  /** Turns a place in the world into one in the picture: x and y from -1 to 1, and z above 1 for what is behind the camera. */
  see(v: Vector3) {
    return v.applyMatrix4(this.clip);
  }
}
