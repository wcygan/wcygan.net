import { ORDERS } from "./model";

export type Point = [number, number, number];

// Both platforms share one x axis, so order n sits in the same column on
// each side: a direct-call outcome directly behind its Kafka record.
export const SLOT = 0.58;
export const slotX = (index: number) => (index - (ORDERS - 1) / 2) * SLOT;
export const edgeX = (index: number) => slotX(index) - SLOT / 2;

export const SERVICE: Point = [1.3, 1, 1.1];
export const SERVICE_Y = SERVICE[1] / 2 - 0.05;
export const CHECKOUT_X = -4.6;
export const ANALYTICS_X = 4.6;
export const PLATFORM_WIDTH = ANALYTICS_X - CHECKOUT_X + SERVICE[0] + 0.7;
/** Service names sit on the platform in front of each box. */
export const NAME_DZ = SERVICE[2] / 2 + 0.32;

/**
 * Two separate platforms with open floor between them: the direct call at
 * the back, Kafka in front. Each title sits on its platform's front strip,
 * where no record ever travels.
 */
export const DIRECT_PLATFORM = { z: -3.8, depth: 3.2 };
export const DIRECT_TITLE_Z = -2.5;
export const DIRECT_Z = -4.15;
export const BEAM_Y = 0.45;
export const BEAM = 0.13;
export const BEAM_FROM = CHECKOUT_X + SERVICE[0] / 2;
export const BEAM_TO = ANALYTICS_X - SERVICE[0] / 2;
/** Where a direct call breaks while Analytics is offline. */
export const BREAK_X = 3.05;
export const BREAK_GAP = 0.6;
/**
 * One outcome tile per order, in front of the beam so each call's result
 * faces the starting camera; the title keeps the strip in front of them.
 */
export const TILE_Z = DIRECT_Z + 0.85;

export const KAFKA_PLATFORM = { z: 1.15, depth: 4.2 };
export const KAFKA_TITLE_Z = 2.95;
export const LOG_Z = 0.25;
export const LOG_WIDTH = ORDERS * SLOT + 0.3;
export const RECORD: Point = [0.42, 0.42, 0.66];
export const RECORD_Y = 0.16;
/** Analytics' read position lane, in front of the log. */
export const LANE_Z = 1.3;
/** The lag chip rides its own strip in front of the lane, clear of records. */
export const CHIP_DZ = 0.5;

export const TARGET: Point = [0, 0, -1.1];
