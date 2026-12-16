import { clamp01, easeInOut, hash2, mix } from '../../ascii/helpers';

/** The loop, in seconds. The self-shake and window glow are periodic in this. */
export const LOOP = 40;

/** Radius of the glass, and the radius flakes are kept inside. */
export const GLOBE_RADIUS = 1.5;
const INNER_RADIUS = GLOBE_RADIUS - 0.08;

/** Height of the snowy floor's rim inside the glass (the floor is a gentle hill). */
export const FLOOR_Y = -0.95;
export const FLAKE_COUNT = 420;

/** How far above the hill a settled flake lies (the drift of snow sits just under). */
export const RESTING_LIFT = 0.03;

/** Where the loop stirs the snow on its own, and how long it takes to settle. */
export const STIR_START = 12;
export const STIR_END = 22;

/** The snowy hill under the cottage: highest in the middle, level at the glass. */
export function groundHeight(x: number, z: number): number {
  const r2 = (x * x + z * z) / (1.1 * 1.1);
  const hill = Math.max(0, 1 - r2);
  return FLOOR_Y + 0.02 + 0.3 * hill * hill + 0.025 * Math.sin(x * 5 + z * 3);
}

export interface Flake {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Lying on the ground, waiting to be stirred up. */
  rest: boolean;
  /** Fixed per-flake 0–1 numbers that make each one fall a little differently. */
  a: number;
  b: number;
  c: number;
}

/** A starting snowfall: deterministic, with most flakes in the air and a few already down. */
export function makeFlakes(count = FLAKE_COUNT): Flake[] {
  const flakes: Flake[] = [];
  for (let i = 0; i < count; i++) {
    const u = hash2(i, 1, 11);
    const v = hash2(i, 2, 11);
    const w = hash2(i, 3, 11);
    const angle = u * Math.PI * 2;
    const radius = Math.sqrt(v) * 1.0;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const top = Math.sqrt(Math.max(0.05, INNER_RADIUS ** 2 - radius ** 2));
    const ground = groundHeight(x, z);
    const y = mix(ground + 0.02, top, w);
    flakes.push({
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rest: false,
      a: hash2(i, 4, 11),
      b: hash2(i, 5, 11),
      c: hash2(i, 6, 11),
    });
  }
  return flakes;
}

/** A shake fades away over a couple of seconds. `a` and the result are 0–1. */
export function decayAgitation(a: number, dt: number): number {
  return a * Math.exp(-Math.max(0, dt) / 2.2);
}

/** Add a shake of `amount` to the current agitation, never above 1. */
export function kickAgitation(a: number, amount: number): number {
  return clamp01(a + Math.max(0, amount));
}

/** How hard the loop shakes the globe by itself at time `t` (0 outside the stir). */
export function autoAgitation(t: number): number {
  const time = ((t % LOOP) + LOOP) % LOOP;
  if (time < STIR_START || time > STIR_END) return 0;
  const k = (time - STIR_START) / (STIR_END - STIR_START);
  // A quick rise and a long fade.
  return 0.85 * Math.sin(Math.PI * Math.pow(k, 0.55)) ** 1.5;
}

/** A small rock of the whole globe during the self-shake, in radians. */
export function autoTilt(t: number): number {
  const time = ((t % LOOP) + LOOP) % LOOP;
  if (time < STIR_START || time > STIR_START + 4) return 0;
  const k = (time - STIR_START) / 4;
  return Math.sin(k * Math.PI * 4) * (1 - k) * 0.09;
}

/** The cottage window, 0.55 (cosy) to 1 (glowing) once the snow has begun to settle. */
export function windowGlow(t: number): number {
  const time = ((t % LOOP) + LOOP) % LOOP;
  const up = easeInOut(clamp01((time - 26) / 4));
  const down = easeInOut(clamp01((time - 36) / 3.5));
  return mix(0.55, 1, up * (1 - down));
}

/** The little star above the pines: 0 mostly, rising to 1 as the snow settles. */
export function starGlow(t: number): number {
  const time = ((t % LOOP) + LOOP) % LOOP;
  const up = easeInOut(clamp01((time - 28) / 3));
  const down = easeInOut(clamp01((time - 35) / 4));
  return up * (1 - down);
}

/** Whether a point is inside the glass with a small margin. */
export function insideGlobe(x: number, y: number, z: number): boolean {
  return x * x + y * y + z * z <= INNER_RADIUS ** 2 + 1e-6;
}

/**
 * Move one flake forward `dt` seconds. `agitation` (0–1) stirs it up in a swirl;
 * at 0 it drifts down gently and comes to rest on the hill.
 */
export function stepFlake(
  f: Flake,
  dt: number,
  agitation: number,
  t: number,
): void {
  if (dt <= 0) return;
  const step = Math.min(dt, 0.1);
  const stir = clamp01(agitation);

  if (f.rest) {
    // Lying down; lifts when the shake is hard enough for this flake.
    if (stir < 0.18 + 0.5 * f.c) return;
    f.rest = false;
    f.vy = 0.5 + stir;
  }

  // Gentle fall, with a sway that differs per flake.
  const fall = -(0.14 + 0.14 * f.a);
  f.vy += (fall - f.vy) * Math.min(1, step * 1.2);
  f.vx += Math.sin(t * 0.6 + f.b * 20) * 0.05 * step;
  f.vz += Math.cos(t * 0.5 + f.c * 20) * 0.05 * step;

  if (stir > 0.02) {
    // A swirl around the middle, and a lift that is stronger for light flakes.
    // Each flake is steered toward a swirl velocity (not pushed round and round,
    // which would spiral outward), plus a little wobble.
    const height = clamp01((f.y - FLOOR_Y) / 2.2);
    const w = stir * (1.1 + 0.9 * f.a) * (0.7 + 0.5 * height);
    const blend = Math.min(1, step * 3);
    f.vx +=
      (-f.z * w - f.vx) * blend +
      Math.sin(t * 2.3 + f.a * 30) * stir * 0.5 * step;
    f.vz +=
      (f.x * w - f.vz) * blend +
      Math.cos(t * 2.1 + f.b * 30) * stir * 0.5 * step;
    // Each flake is also drawn toward its own height in the globe (low, middle
    // or high), so a shake fills the whole glass from hill to dome. A soft pull
    // toward the middle keeps the snow off the shell.
    const reach = Math.hypot(f.x, f.y, f.z) / INNER_RADIUS;
    const targetY =
      mix(FLOOR_Y + 0.2, 1.05, f.b) + 0.25 * Math.sin(t * 1.3 + f.c * 20);
    f.vy +=
      (clamp01(stir * 1.6) * (targetY - f.y) * 1.4 - f.vy * 0.2) * step * 2.2 +
      stir * 0.6 * step * Math.sin(t * 1.7 + f.c * 9);
    const pull = stir * 2.2 * reach * reach * step;
    f.vx -= f.x * pull;
    f.vz -= f.z * pull;
  }

  const damp = Math.exp(-step * 1.5);
  f.vx *= damp;
  f.vy *= damp;
  f.vz *= damp;
  f.x += f.vx * step;
  f.y += f.vy * step;
  f.z += f.vz * step;

  // Keep inside the glass: nudge back and lose some speed.
  const r = Math.hypot(f.x, f.y, f.z);
  if (r > INNER_RADIUS) {
    const k = INNER_RADIUS / r;
    f.x *= k;
    f.y *= k;
    f.z *= k;
    f.vx *= 0.4;
    f.vy = Math.min(f.vy, 0) * 0.4;
    f.vz *= 0.4;
  }

  // Land on the hill.
  const ground = groundHeight(f.x, f.z) + RESTING_LIFT;
  if (f.y < ground) {
    f.y = ground;
    if (stir < 0.15) {
      f.rest = true;
      f.vx = f.vy = f.vz = 0;
    } else {
      f.vy = Math.abs(f.vy) * 0.3;
    }
  }
}

/** Share (0–1) of the flakes lying on the hill. The snow drift grows with it. */
export function settledFraction(flakes: readonly Flake[]): number {
  if (flakes.length === 0) return 0;
  let n = 0;
  for (const f of flakes) if (f.rest) n++;
  return n / flakes.length;
}

export const SMOKE_PUFFS = 6;
const SMOKE_LIFE = 6;

export interface Puff {
  /** Offset from the chimney top. */
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
}

/**
 * Chimney smoke: puff `i` rises from the chimney, drifts sideways on a slow
 * curl, swells and fades. Each puff is 1/SMOKE_PUFFS of a life behind the last.
 * `glow` (0.55–1) is the window glow, so the fire burns brighter when settled.
 */
export function smokePuff(i: number, t: number, glow = 0.7): Puff {
  const age = (((t / SMOKE_LIFE + i / SMOKE_PUFFS) % 1) + 1) % 1;
  const curl = Math.sin(age * Math.PI * 2.4 + i * 1.7);
  const fade = Math.sin(Math.PI * age) ** 1.3;
  return {
    x: 0.03 + age * 0.22 + curl * 0.04 * age,
    y: age * 0.5,
    z: 0.02 * curl,
    scale: 0.06 + age * 0.17,
    opacity: fade * 0.4 * glow,
  };
}

export const GLINTS = 22;

/**
 * Where glint `i` sparkles on the hill: a fixed spot (x, z) and a 0–1 twinkle
 * at time `t`, only once the snow has settled (`settled` is 0–1).
 */
export function glint(
  i: number,
  t: number,
  settled: number,
): { x: number; z: number; twinkle: number } {
  const angle = hash2(i, 1, 21) * Math.PI * 2;
  const radius = 0.25 + Math.sqrt(hash2(i, 2, 21)) * 0.8;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const wave = 0.5 + 0.5 * Math.sin(t * (1.6 + hash2(i, 3, 21)) + i * 2.3);
  return { x, z, twinkle: clamp01(settled * 1.4 - 0.3) * wave ** 2 };
}
