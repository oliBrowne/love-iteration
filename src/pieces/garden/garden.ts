import {
  clamp01,
  easeInOut,
  hash2,
  mix,
  phaseAt,
  type Phase,
} from '../../ascii/helpers';

/** The loop, in seconds. Everything below is periodic in this, so it has no seam. */
export const LOOP = 40;

export const PHASES: readonly Phase[] = [
  { name: 'dawn', seconds: 8 },
  { name: 'bloom', seconds: 10 },
  { name: 'breeze', seconds: 9 },
  { name: 'dusk', seconds: 13 },
];

/** Seconds into the loop at which the breeze peaks and the blossom lets go. */
export const GUST_AT = 22;

const wrap = (t: number) => ((t % LOOP) + LOOP) % LOOP;
const TAU = Math.PI * 2;

export type Rgb = readonly [number, number, number];

export const hexToRgb = (hex: number): Rgb => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];

interface SkyKey {
  t: number;
  top: number;
  bottom: number;
  /** Colour of the sun's light. */
  light: number;
  /** 0 by day, 1 in deep night. */
  night: number;
}

const SKY_KEYS: readonly SkyKey[] = [
  { t: 0, top: 0x9db0dc, bottom: 0xffc9b5, light: 0xffd2b0, night: 0 },
  { t: 10, top: 0x7fb6ea, bottom: 0xf8ecdc, light: 0xfff4e2, night: 0 },
  { t: 18, top: 0x8da6d8, bottom: 0xffdcae, light: 0xffe2b8, night: 0 },
  { t: 23, top: 0x6a5a9c, bottom: 0xf5a98c, light: 0xffb98e, night: 0.2 },
  { t: 30, top: 0x1d1f4a, bottom: 0x5b3f78, light: 0x8aa0e0, night: 0.85 },
  { t: 36, top: 0x14173d, bottom: 0x3f2d68, light: 0x8095d8, night: 1 },
];

const lerpRgb = (a: Rgb, b: Rgb, k: number): [number, number, number] => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

export interface SkyState {
  top: Rgb;
  bottom: Rgb;
  light: Rgb;
  night: number;
}

/** Sky colours through the day. The last key blends back into the first, so it loops. */
export function skyAt(t: number): SkyState {
  const time = wrap(t);
  let i = SKY_KEYS.length - 1;
  while (i > 0 && (SKY_KEYS[i]?.t ?? 0) > time) i--;
  const a = SKY_KEYS[i] as SkyKey;
  const b = SKY_KEYS[(i + 1) % SKY_KEYS.length] as SkyKey;
  const end = b.t <= a.t ? b.t + LOOP : b.t;
  const k = easeInOut((time - a.t) / (end - a.t));
  return {
    top: lerpRgb(hexToRgb(a.top), hexToRgb(b.top), k),
    bottom: lerpRgb(hexToRgb(a.bottom), hexToRgb(b.bottom), k),
    light: lerpRgb(hexToRgb(a.light), hexToRgb(b.light), k),
    night: mix(a.night, b.night, k),
  };
}

/** The sun rises in the east, crosses and sets; the moon is opposite it. */
export function sunAt(t: number): { x: number; y: number } {
  const a = (wrap(t) / LOOP) * TAU;
  return { x: -Math.cos(a) * 9, y: Math.sin(a) * 6 - 0.4 };
}

export function moonAt(t: number): { x: number; y: number } {
  const s = sunAt(t + LOOP / 2);
  return { x: s.x, y: s.y + 0.4 };
}

/** The island turns once per loop and bobs twice, as if floating on air. */
export function turnAt(t: number): number {
  return (wrap(t) / LOOP) * TAU;
}

export function bobAt(t: number): number {
  return 0.07 * Math.sin((wrap(t) / LOOP) * TAU * 2);
}

/** A bell of wind: 0 almost always, 1 at the peak of the breeze. */
export function gustAt(t: number): number {
  const d = (wrap(t) - GUST_AT) / 3.2;
  return Math.exp(-d * d);
}

/**
 * How far something leans in the wind. `phase` offsets it so plants do not move in unison;
 * stronger in the gust. Radians.
 */
export function swayAt(t: number, phase = 0, tap = 0): number {
  const a = (wrap(t) / LOOP) * TAU;
  const gust = Math.min(1.4, gustAt(t) + tap);
  return (
    (0.03 + 0.1 * gust) * Math.sin(a * 8 + phase) +
    0.02 * Math.sin(a * 3 + phase * 1.7) +
    0.09 * gust
  );
}

export interface Flower {
  x: number;
  z: number;
  height: number;
  hue: 0 | 1 | 2;
  /** When it opens, and when it begins to close for the night, in loop seconds. */
  opensAt: number;
  closesAt: number;
  phase: number;
}

export const FLOWER_COUNT = 11;
export const ISLAND_RADIUS = 1.5;

/** Flowers scattered over the grass, deterministic so the picture never shuffles. */
export function makeFlowers(): Flower[] {
  const flowers: Flower[] = [];
  for (let i = 0; i < FLOWER_COUNT; i++) {
    const angle = i * 2.399 + 0.6;
    const radius = 0.45 + 0.85 * Math.sqrt((i + 0.5) / FLOWER_COUNT);
    flowers.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      height: 0.32 + 0.22 * hash2(i, 3),
      hue: (i % 3) as 0 | 1 | 2,
      opensAt: 8.5 + i * 0.75,
      closesAt: 33 + 3 * hash2(i, 9),
      phase: hash2(i, 5) * TAU,
    });
  }
  return flowers;
}

/** 0.2 for a closed bud up to 1 for an open flower. Buds open one by one, then close at night. */
export function openAt(flower: Flower, t: number): number {
  const time = wrap(t);
  const bud = 0.2;
  if (time < flower.opensAt) return bud;
  if (time < flower.closesAt) {
    return mix(bud, 1, easeInOut((time - flower.opensAt) / 2.5));
  }
  return mix(1, bud, easeInOut((time - flower.closesAt) / 3));
}

export const PETAL_COUNT = 30;
const PETAL_LIFE = 7;

export interface Petal {
  x: number;
  y: number;
  z: number;
  spin: number;
  alpha: number;
}

/** Blossom let go from the tree's crown at the breeze, drifting off downwind. */
export function petalAt(i: number, t: number): Petal {
  const time = wrap(t);
  const start = GUST_AT - 2.5 + i * 0.28;
  const age = time - start;
  if (age < 0 || age > PETAL_LIFE) {
    return { x: 0, y: 0, z: 0, spin: 0, alpha: 0 };
  }
  const k = age / PETAL_LIFE;
  const side = hash2(i, 21) * 2 - 1;
  return {
    x:
      -0.5 + age * (0.55 + 0.35 * hash2(i, 22)) + 0.3 * Math.sin(age * 1.6 + i),
    y: 1.75 - age * 0.2 - k * k * 0.8 + 0.12 * Math.sin(age * 2.3 + i * 2),
    z: 0.1 + side * 0.9 * k + 0.2 * Math.cos(age * 1.3 + i),
    spin: age * (2 + hash2(i, 23) * 2),
    alpha: Math.min(1, age * 2) * (1 - clamp01((k - 0.7) / 0.3)),
  };
}

export const FIREFLY_COUNT = 16;

export interface Firefly {
  x: number;
  y: number;
  z: number;
  /** 0 to 1 glow. */
  glow: number;
}

/** Tiny lights drifting over the island at night. */
export function fireflyAt(i: number, t: number): Firefly {
  const a = (wrap(t) / LOOP) * TAU;
  const k = 1 + (i % 3);
  const r = 0.5 + 1.4 * hash2(i, 31);
  const p = hash2(i, 32) * TAU;
  const night = skyAt(t).night;
  const twinkle = 0.5 + 0.5 * Math.sin(a * (10 + (i % 5) * 3) + p);
  return {
    x: Math.cos(a * k + p) * r,
    y: 0.45 + 0.9 * hash2(i, 33) + 0.12 * Math.sin(a * 6 + p),
    z: Math.sin(a * k * 1 + p * 1.3) * r,
    glow: clamp01((night - 0.35) / 0.4) * (0.35 + 0.65 * twinkle),
  };
}

export const BUTTERFLY_COUNT = 2;

export interface Butterfly {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Wing angle in radians. */
  flap: number;
  alpha: number;
}

/** Two butterflies wander on looping paths by day and are gone by night. */
export function butterflyAt(i: number, t: number): Butterfly {
  const a = (wrap(t) / LOOP) * TAU;
  const dir = i === 0 ? 1 : -1;
  const x = Math.cos(a * 3 * dir + i * 2) * (1.7 + 0.2 * i);
  const z = Math.sin(a * 3 * dir + i * 2) * (1.3 + 0.2 * i);
  const dx = -Math.sin(a * 3 * dir + i * 2) * dir;
  const dz = Math.cos(a * 3 * dir + i * 2) * dir;
  return {
    x,
    y: 1.0 + 0.3 * Math.sin(a * 9 + i * 3),
    z,
    heading: Math.atan2(dx, dz),
    flap: 0.2 + 0.9 * (0.5 + 0.5 * Math.sin(a * 480 + i)),
    alpha: clamp01(1 - (skyAt(t).night - 0.1) / 0.3),
  };
}

export const CLOUD_COUNT = 4;

/** Slow low clouds ring the island once per loop at their own heights. */
export function cloudAt(
  i: number,
  t: number,
): { x: number; y: number; z: number } {
  const a = (wrap(t) / LOOP) * TAU * (i % 2 === 0 ? 1 : -1) + i * 1.7;
  const r = 3.4 + 0.5 * (i % 3);
  return {
    x: Math.cos(a) * r,
    y: 0.2 + 0.65 * i - 0.3 * (i % 2),
    z: Math.sin(a) * r - 1.5,
  };
}

/** The lantern post glows as it gets dark. */
export function lanternGlowAt(t: number): number {
  return clamp01((skyAt(t).night - 0.1) / 0.5);
}

/** Which phase is in progress, for tests and for the still. */
export function phaseNameAt(t: number): string {
  return phaseAt(PHASES, t).name;
}
