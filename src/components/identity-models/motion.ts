import { Euler, Quaternion, Vector3 } from "three";
import type { IdentityModelId } from "./models";

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const scratch = new Quaternion();

/** Seconds for one full loop. Different lengths keep the row from marching. */
export const LOOP_SECONDS: Record<IdentityModelId, number> = {
  github: 15,
  linkedin: 18,
  projects: 20,
};

/** Three-quarter views, so the still image already shows depth. */
const REST: Record<IdentityModelId, Quaternion> = {
  github: new Quaternion().setFromEuler(new Euler(0.2, -0.42, 0.03)),
  linkedin: new Quaternion().setFromEuler(new Euler(0.2, 0.42, -0.03)),
  projects: new Quaternion().setFromEuler(new Euler(0.5, -0.66, 0)),
};

/** How strongly a logo slows while a face is toward the reader. */
const LINGER = 0.82;

/**
 * Orientation at a time in seconds. Time zero is the still image's pose.
 * Logos turn about their vertical axis, slowing on each face and passing
 * quickly through the unreadable edge. The die turns about two axes at once,
 * one twice as fast, which shows every face at a constant speed.
 */
export function orientationAt(
  id: IdentityModelId,
  seconds: number,
  out: Quaternion,
): Quaternion {
  const phase = ((seconds / LOOP_SECONDS[id]) % 1) * Math.PI * 2;
  if (id === "projects") {
    return out
      .setFromAxisAngle(Y, phase)
      .multiply(scratch.setFromAxisAngle(X, 2 * phase))
      .multiply(REST[id]);
  }
  const direction = id === "github" ? 1 : -1;
  const turn = phase - (LINGER / 2) * Math.sin(2 * phase);
  return out
    .copy(REST[id])
    .multiply(scratch.setFromAxisAngle(Y, direction * turn));
}
