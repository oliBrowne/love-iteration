import { clamp01, easeInOut, hash2, mix } from '../../ascii/helpers';

/** The loop, in seconds. Dusk deepens to night and the window warms, then it rests and repeats. */
export const LOOP = 36;
export const FLAKE_COUNT = 360;
export const SMOKE_PUFFS = 9;

/** Snow falls inside this box in front of the cottage. */
export const SNOW_WIDTH = 9;
export const SNOW_DEPTH = 7;
export const SNOW_TOP = 4.2;
export const SNOW_BOTTOM = -0.4;

/** Where the chimney mouth is, in scene units. */
export const CHIMNEY = { x: 0.62, y: 1.72, z: 0 };

export function loopTime(t: number): number {
  return ((t % LOOP) + LOOP) % LOOP;
}

/** 0 at dusk, 1 at deep night, then back: the sky darkens over the first half of the loop. */
export function nightAmount(t: number): number {
  const u = loopTime(t) / LOOP;
  return easeInOut(clamp01(u < 0.5 ? u * 2 : 2 - u * 2));
}

/** How lit the window is: it warms as the night deepens, with a slow candle flicker. */
export function windowGlow(t: number): number {
  const base = mix(0.55, 1, nightAmount(t));
  const flicker = 0.06 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 12.1 + 1.3);
  return clamp01(base + flicker);
}

/** Gentle wind: a slow sideways push that comes and goes. */
export function wind(t: number): number {
  return 0.35 + 0.3 * Math.sin(t * 0.35) + 0.15 * Math.sin(t * 0.9 + 2);
}

export interface FlakePoint {
  x: number;
  y: number;
  z: number;
  size: number;
}

/** A snowflake's place at time `t`. Pure and periodic, so the loop has no seam. */
export function flakePosition(i: number, t: number): FlakePoint {
  const a = hash2(i, 1, 21);
  const b = hash2(i, 2, 21);
  const c = hash2(i, 3, 21);
  const d = hash2(i, 4, 21);
  const speed = 0.35 + 0.45 * d;
  // Whole number of falls per loop so every flake returns to its start.
  const falls = Math.max(
    1,
    Math.round((speed * LOOP) / (SNOW_TOP - SNOW_BOTTOM)),
  );
  const phase = loopTime(t) / LOOP;
  const progress = (a + phase * falls) % 1;
  const y = mix(SNOW_TOP, SNOW_BOTTOM, progress);
  const sway = Math.sin(phase * Math.PI * 2 * 3 + b * 20) * 0.18;
  const drift = Math.sin(phase * Math.PI * 2) * 0.5 * (0.5 + c);
  return {
    x: (b - 0.5) * SNOW_WIDTH + sway + drift,
    y,
    z: -SNOW_DEPTH * 0.5 + c * SNOW_DEPTH,
    size: 0.05 + 0.07 * d,
  };
}

export interface SmokePuff {
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
}

/** One puff of chimney smoke: it rises, swells, leans with the wind and fades. */
export function smokePuff(i: number, t: number): SmokePuff {
  const life = 7;
  const age = (((t / life + i / SMOKE_PUFFS) % 1) + 1) % 1;
  const rise = age * 2.3;
  const lean = wind(t) * age * age * 1.4;
  const fadeIn = clamp01(age / 0.12);
  const fadeOut = 1 - clamp01((age - 0.45) / 0.55);
  return {
    x: CHIMNEY.x + lean + Math.sin(age * 7 + i * 1.7) * 0.07,
    y: CHIMNEY.y + rise,
    z: CHIMNEY.z,
    scale: 0.22 + age * 0.75,
    opacity: 0.5 * fadeIn * fadeOut,
  };
}

/** A few small stars that blink in as the night deepens: 0–1 for star `i`. */
export function starAlpha(i: number, t: number): number {
  const reveal = clamp01((nightAmount(t) - hash2(i, 9, 3) * 0.7) * 3);
  return reveal * (0.65 + 0.35 * Math.sin(t * 1.2 + i * 2.1));
}

/** Where tree `i` of the pine row stands; deterministic. */
export function pinePosition(i: number): { x: number; z: number; h: number } {
  const side = i % 2 === 0 ? -1 : 1;
  const row = Math.floor(i / 2);
  return {
    x: side * (1.9 + row * 0.9 + hash2(i, 1, 4) * 0.5),
    z: -1.2 - row * 0.5 - hash2(i, 2, 4) * 0.8,
    h: 1.2 + hash2(i, 3, 4) * 0.9 + row * 0.15,
  };
}

/** When the shooting star crosses the sky, and for how long, inside the loop. */
export const SHOOT_START = 21;
export const SHOOT_LENGTH = 2.2;

export interface ShootingStar {
  /** 0 before and after the streak, otherwise a fade that peaks mid-flight. */
  alpha: number;
  x: number;
  y: number;
}

/** A single shooting star that streaks across the deep night, once per loop. */
export function shootingStar(t: number): ShootingStar {
  const u = (loopTime(t) - SHOOT_START) / SHOOT_LENGTH;
  if (u <= 0 || u >= 1) return { alpha: 0, x: 0, y: 0 };
  const e = easeInOut(u);
  return {
    alpha: Math.sin(u * Math.PI),
    x: mix(-3.2, 2.6, e),
    y: mix(5.4, 3.2, e),
  };
}

/** The porch lantern: a small steady glow with a quicker flicker than the window. */
export function lanternGlow(t: number): number {
  const base = mix(0.6, 0.95, nightAmount(t));
  return clamp01(
    base + 0.07 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7 + 0.8),
  );
}

/** Fence posts along the front, left and right of the path; deterministic. */
export function fencePost(i: number): { x: number; z: number; h: number } {
  const side = i % 2 === 0 ? -1 : 1;
  const k = Math.floor(i / 2);
  return {
    x: side * (1.35 + k * 0.42),
    z: 1.9 - k * 0.06,
    h: 0.42 + hash2(i, 5, 4) * 0.08,
  };
}

/** Snow drifts banked against the walls: position and size of mound `i`. */
export function driftMound(i: number): { x: number; z: number; r: number } {
  return {
    x: -1.7 + i * 0.62 + (hash2(i, 6, 4) - 0.5) * 0.2,
    z: 0.95 + hash2(i, 7, 4) * 0.2,
    r: 0.32 + hash2(i, 8, 4) * 0.2,
  };
}
export const DRIFTS = 7;
export const FENCE_POSTS = 8;

/** The door's x position, so drifts and footprints leave the way in clear. */
export const DOOR_X = 0.5;

/** Whether drift `i` would bank against the doorway; those are left out. */
export function driftBlocksDoor(i: number): boolean {
  return Math.abs(driftMound(i).x - DOOR_X) < 0.8;
}

export const FOOTPRINTS = 9;

/** Footprints from the gate to the door: alternating feet, slightly off-line. */
export function footprint(i: number): { x: number; z: number; angle: number } {
  const u = i / (FOOTPRINTS - 1);
  const foot = i % 2 === 0 ? -1 : 1;
  return {
    x: DOOR_X + Math.sin(u * 2.4) * 0.22 + foot * 0.07,
    z: mix(3.3, 1.2, u),
    angle: Math.sin(u * 2.4) * 0.35,
  };
}

/** Snow settles over the loop: drifts swell from 0.75 to full as the night deepens. */
export function snowBuild(t: number): number {
  return mix(0.75, 1, nightAmount(t));
}

/** The moon climbs and brightens as the night deepens: 0–1. */
export function moonAmount(t: number): number {
  return clamp01((nightAmount(t) - 0.15) / 0.6);
}
