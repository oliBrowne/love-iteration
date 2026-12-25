import { clamp01, easeInOut, hash2, mix } from '../../ascii/helpers';

/** The loop, in seconds. Everything periodic below repeats on this. */
export const LOOP = 36;
export const FIREFLY_COUNT = 26;
/** Inside the jar: radius of the glass and the vertical range flies may use. */
export const JAR_RADIUS = 0.9;
export const JAR_BOTTOM = -1.0;
export const JAR_TOP = 0.95;
/** Far-away fireflies outside the jar, in the meadow behind. */
export const FAR_COUNT = 34;

/** Seconds into the loop. Safe for negative and non-finite input. */
export function loopTime(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return ((t % LOOP) + LOOP) % LOOP;
}

/**
 * How far the fireflies are drawn into step, 0–1. They blink on their own
 * until the middle of the loop, ease into one shared rhythm (the surprise),
 * then drift apart again.
 */
export function syncAmount(t: number): number {
  const time = loopTime(t);
  const up = easeInOut(clamp01((time - 13) / 6));
  const down = easeInOut(clamp01((time - 27) / 6));
  return up * (1 - down);
}

/** The shared heartbeat all fireflies follow at full sync, 0–1. */
export function sharedPulse(t: number): number {
  const beat = Math.sin(t * 1.9);
  return clamp01(0.5 + 0.5 * beat) ** 3;
}

/** One firefly's own slow blink, 0–1, different for each. */
export function ownPulse(i: number, t: number): number {
  const rate = 0.7 + hash2(i, 1, 31) * 0.9;
  const phase = hash2(i, 2, 31) * Math.PI * 2;
  return clamp01(0.5 + 0.55 * Math.sin(t * rate + phase)) ** 2.2;
}

/** Brightness 0–1 of firefly `i`: its own blink, blended into the shared one. */
export function brightness(i: number, t: number): number {
  const s = syncAmount(t);
  return mix(ownPulse(i, t), sharedPulse(t), s);
}

/** A flare from a tap: 0–1, brightest right after `since` = 0, gone by about 2s. */
export function flare(since: number): number {
  if (!(since >= 0)) return 0;
  return Math.exp(-since * 2.2);
}

export interface Pos {
  x: number;
  y: number;
  z: number;
}

/**
 * Where firefly `i` is at time `t`: a slow loop through the jar made from
 * two sines, kept inside the glass. As they sync they gather a little toward
 * the middle and rise.
 */
export function fireflyPosition(i: number, t: number): Pos {
  const a = hash2(i, 3, 31);
  const b = hash2(i, 4, 31);
  const c = hash2(i, 5, 31);
  const s = syncAmount(t);
  const angle = a * Math.PI * 2 + t * (0.12 + 0.18 * b) * (c > 0.5 ? 1 : -1);
  const reach = (0.15 + 0.7 * Math.sqrt(b)) * mix(1, 0.55, s);
  const wob = Math.sin(t * (0.5 + c) + a * 12) * 0.08;
  const r = Math.min(JAR_RADIUS - 0.12, (reach + wob) * JAR_RADIUS);
  const mid = mix(JAR_BOTTOM + 0.25, JAR_TOP - 0.2, hash2(i, 6, 31));
  const y =
    mid +
    Math.sin(t * (0.35 + 0.4 * a) + b * 9) * 0.3 +
    s * 0.12 * Math.sin(t * 0.8 + c * 6);
  return {
    x: Math.cos(angle) * r,
    y: Math.min(JAR_TOP - 0.1, Math.max(JAR_BOTTOM + 0.12, y)),
    z: Math.sin(angle) * r,
  };
}

/** A far firefly in the meadow behind the jar: where it is and how bright. */
export function farFirefly(
  i: number,
  t: number,
): { x: number; y: number; z: number; glow: number } {
  const a = hash2(i, 7, 41);
  const b = hash2(i, 8, 41);
  const c = hash2(i, 9, 41);
  return {
    x: mix(-4.2, 4.2, a) + Math.sin(t * 0.2 + c * 9) * 0.3,
    y: mix(-0.9, 1.6, b) + Math.sin(t * 0.3 + a * 9) * 0.2,
    z: -2 - c * 3,
    glow: clamp01(0.5 + 0.6 * Math.sin(t * (0.5 + b) + c * 20)) ** 2.5 * 0.8,
  };
}

/** The warm glow of the whole jar, 0.25 (dim) to 1 (full sync flash). */
export function jarGlow(t: number, extra = 0): number {
  let sum = 0;
  for (let i = 0; i < FIREFLY_COUNT; i++) sum += brightness(i, t);
  const average = sum / FIREFLY_COUNT;
  return clamp01(mix(0.25, 1, average * 1.4) + extra * 0.4);
}

/** The lid lifts a hair (0–1) during the sync, as if the fireflies were pushing it. */
export function lidLift(t: number): number {
  const time = loopTime(t);
  const up = easeInOut(clamp01((time - 18) / 1.5));
  const down = easeInOut(clamp01((time - 22) / 2));
  return up * (1 - down);
}

/**
 * A moth that circles the jar, drawn toward the light. It loops on the same
 * 36s cycle and comes closer as the glow builds.
 */
export function mothPosition(t: number): Pos & { flap: number } {
  const time = loopTime(t);
  const turn = (time / LOOP) * Math.PI * 4;
  const near = syncAmount(t);
  const radius = mix(2.3, 1.35, near) + 0.12 * Math.sin(turn * 2.5);
  return {
    x: Math.cos(turn) * radius,
    y: mix(0.2, 0.6, near) + 0.35 * Math.sin(turn * 1.5),
    z: Math.sin(turn) * radius * 0.5 + 0.9,
    flap: 0.5 + 0.5 * Math.sin(t * 22),
  };
}

/** A small sideways wobble of the jar after a tap: 0 at rest, fades in ~2s. */
export function jarWobble(since: number): number {
  if (!(since >= 0)) return 0;
  return Math.exp(-since * 2.4) * Math.sin(since * 14) * 0.05;
}

/**
 * A dragonfly that crosses the meadow behind the jar once a loop, hovering and
 * darting as it goes. `fade` is 0 when it is out of sight and 1 mid-crossing.
 */
export function dragonflyPosition(
  t: number,
): Pos & { flap: number; fade: number } {
  const p = clamp01((loopTime(t) - 3) / 11);
  const e = easeInOut(p);
  return {
    x: mix(-4.6, 4.6, e),
    y: 1.0 + 0.3 * Math.sin(p * 11) + 0.15 * Math.sin(p * 27),
    z: -2.6,
    flap: 0.5 + 0.5 * Math.sin(t * 40),
    fade: p <= 0 || p >= 1 ? 0 : Math.min(1, p * 8, (1 - p) * 8),
  };
}
