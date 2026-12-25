/**
 * Scene poses as pure functions of seconds on the model's single clock.
 * Each order and copy is one persistent object: it starts hidden inside a
 * service box and ends at rest, inside a box, or fully faded, so nothing
 * ever swaps or pops.
 */
import {
  ANALYTICS_X,
  BEAM_Y,
  BREAK_X,
  CHECKOUT_X,
  RECORD_Y,
  SERVICE_Y,
  slotX,
} from "./layout";
import { REACH, smooth } from "./model";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const ARC = 0.7;

/** A Kafka record arcs from inside Checkout and rests exactly in its slot. */
export function recordPose(index: number, s: number) {
  const e = smooth(clamp01(s));
  return {
    x: CHECKOUT_X + (slotX(index) - CHECKOUT_X) * e,
    y: SERVICE_Y + (RECORD_Y - SERVICE_Y) * e + Math.sin(Math.PI * e) * ARC,
    visible: s > 0,
    // The number appears as the record descends into its slot, so it never
    // passes over the numbers of records already in the log.
    label: smooth(clamp01((s - 0.85) / 0.15)),
  };
}

/**
 * A direct call rides the beam. Delivered calls end inside Analytics; a call
 * that arrives while Analytics is offline stops at the break, then falls and
 * fades.
 */
export function directPose(s: number, failed: boolean) {
  const t = clamp01(s);
  const ride = BEAM_Y + 0.27;
  if (!failed) {
    const e = smooth(t);
    return {
      x: CHECKOUT_X + (ANALYTICS_X - CHECKOUT_X) * e,
      y: ride,
      opacity: 1,
      red: 0,
      tilt: 0,
      visible: t > 0 && t < 1,
    };
  }
  if (t <= REACH) {
    const e = smooth(t / REACH);
    return {
      x: CHECKOUT_X + (BREAK_X - 0.3 - CHECKOUT_X) * e,
      y: ride,
      opacity: 1,
      red: 0,
      tilt: 0,
      visible: t > 0,
    };
  }
  // Falling starts from rest at the break: velocity and color change from 0.
  const f = (t - REACH) / (1 - REACH);
  return {
    x: BREAK_X - 0.3 + 0.35 * smooth(f),
    y: ride - 1.3 * f * f,
    opacity: 1 - smooth(f),
    red: smooth(clamp01(f / 0.4)),
    tilt: 0.9 * f * f,
    visible: t < 1,
  };
}

/** The outcome tile in front of the beam fades in as the call settles. */
export const tileOpacity = (s: number) => smooth(clamp01((s - 0.8) / 0.2));

/** A read copy leaves its record and ends inside Analytics. */
export function copyPose(index: number, s: number) {
  const e = smooth(clamp01(s));
  return {
    x: slotX(index) + (ANALYTICS_X - slotX(index)) * e,
    y: RECORD_Y + (SERVICE_Y - RECORD_Y) * e + Math.sin(Math.PI * e) * 0.55,
    scale: 0.62 * (1 - 0.25 * e),
    visible: s > 0 && s < 1,
  };
}
