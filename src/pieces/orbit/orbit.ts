import {
  clamp01,
  easeInOut,
  hash2,
  mix,
  phaseAt,
  type Phase,
} from '../../ascii/helpers';

/** The loop, in seconds. Everything below is periodic in this, so it has no seam. */
export const LOOP = 36;

export const PHASES: readonly Phase[] = [
  { name: 'drift', seconds: 9 },
  { name: 'approach', seconds: 8 },
  { name: 'flare', seconds: 5 },
  { name: 'settle', seconds: 14 },
];

/** Seconds into the loop at which the stars pass closest and flare. */
export const FLARE_AT = 19.5;

const wrap = (t: number) => ((t % LOOP) + LOOP) % LOOP;

/**
 * How close the two stars are, 0 (a wide, lazy orbit) to 1 (nearly touching). It rises through
 * the approach, holds through the flare and relaxes through the settle.
 */
export function closenessAt(t: number): number {
  const time = wrap(t);
  if (time < 9) return 0;
  if (time < 17) return easeInOut((time - 9) / 8);
  if (time < 22) return 1;
  if (time < 33) return 1 - easeInOut((time - 22) / 11);
  return 0;
}

/** A bell-shaped burst, 0 outside the flare and 1 at its peak. */
export function flareAt(t: number): number {
  const d = (wrap(t) - FLARE_AT) / 1.9;
  return Math.exp(-d * d);
}

/** Seconds since the flare began, or -1 when it is not in progress. */
export function sinceFlare(t: number): number {
  const s = wrap(t) - (FLARE_AT - 1);
  return s >= 0 && s < 9 ? s : -1;
}

const STEPS_PER_SECOND = 30;
const TABLE: Float64Array = buildAngleTable();

/** Whole turns the pair makes in one loop. Faster while close, like a real binary. */
function buildAngleTable(): Float64Array {
  const steps = LOOP * STEPS_PER_SECOND;
  const table = new Float64Array(steps + 1);
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    table[i] = sum;
    const c = closenessAt((i + 0.5) / STEPS_PER_SECOND);
    sum += 1 + 3.2 * c * c;
  }
  table[steps] = sum;
  // Rescale so the loop is exactly four whole turns and the end meets the start.
  const scale = (Math.PI * 2 * 4) / sum;
  for (let i = 0; i <= steps; i++) table[i] = (table[i] ?? 0) * scale;
  return table;
}

/** The angle of the pair at time `t`, in radians; four whole turns per loop. */
export function orbitAngle(t: number): number {
  const turns = Math.floor(t / LOOP);
  const x = wrap(t) * STEPS_PER_SECOND;
  const i = Math.min(Math.floor(x), TABLE.length - 2);
  const f = x - i;
  const base = mix(TABLE[i] ?? 0, TABLE[i + 1] ?? 0, f);
  return base + turns * Math.PI * 2 * 4;
}

/** Half the gap between the two stars, in world units. */
export function separationAt(t: number): number {
  const c = closenessAt(t);
  // A gentle breathing so the orbit is never perfectly round.
  const breathe = 1 + 0.08 * Math.sin((wrap(t) / LOOP) * Math.PI * 2 * 3);
  return mix(0.95, 0.3, c) * breathe;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Where the pair's centre of mass is: a slow lazy figure-eight. */
export function centreAt(t: number): { x: number; y: number } {
  const u = (wrap(t) / LOOP) * Math.PI * 2;
  return { x: 0.18 * Math.sin(u), y: 0.1 * Math.sin(2 * u) };
}

/** Star A is the larger and warmer; star B is the smaller, cooler one. */
export const STAR_MASS = { a: 1.15, b: 0.85 } as const;

/**
 * World position of one star. The orbit is tilted toward the viewer, so each star swings in
 * front of its partner and behind it, and nearer reads bigger.
 */
export function starPosition(which: 'a' | 'b', t: number): Vec3 {
  const angle = orbitAngle(t) + (which === 'a' ? 0 : Math.PI);
  const d = separationAt(t) * (which === 'a' ? 0.85 : 1.15);
  const centre = centreAt(t);
  const tilt = 0.5;
  const cx = Math.cos(angle) * d;
  const cy = Math.sin(angle) * d;
  return {
    x: centre.x + cx * 1.25,
    y: centre.y + cy * Math.cos(tilt) * 0.9,
    z: cy * Math.sin(tilt),
  };
}

/** Brightness of a star: it swells to the flare and breathes softly the rest of the time. */
export function starGlowAt(which: 'a' | 'b', t: number): number {
  const slow = Math.sin(
    wrap(t) * (which === 'a' ? 1.7 : 2.3) + (which === 'a' ? 0 : 1.9),
  );
  return 0.8 + 0.07 * slow + 0.6 * flareAt(t);
}

/** Trail samples: positions of one star a little in the past, newest first, with a fade. */
export interface TrailPoint extends Vec3 {
  /** 1 at the star, 0 at the tail. */
  fade: number;
}

export const TRAIL_SAMPLES = 170;
export const TRAIL_STEP = 0.02;

export function trailPoint(
  which: 'a' | 'b',
  t: number,
  index: number,
): TrailPoint {
  const age = index * TRAIL_STEP * (1 + index * 0.008);
  const p = starPosition(which, t - age);
  const fade = 1 - clamp01(index / (TRAIL_SAMPLES - 1));
  return { ...p, fade: fade * fade };
}

export interface Spark {
  x: number;
  y: number;
  z: number;
  /** 0 to 1, how bright. */
  alpha: number;
}

export const SPARK_COUNT = 56;

/** A burst of sparks thrown outward from the pair when they pass closest. */
export function sparkAt(index: number, t: number): Spark {
  const s = sinceFlare(t);
  if (s < 0) return { x: 0, y: 0, z: 0, alpha: 0 };
  const born = 1; // The flare peak is one second in.
  const age = s - born;
  if (age < 0) return { x: 0, y: 0, z: 0, alpha: 0 };
  const angle = hash2(index, 1, 3) * Math.PI * 2;
  const speed = mix(0.25, 1.1, hash2(index, 2, 3));
  const lift = (hash2(index, 3, 3) - 0.5) * 0.9;
  const centre = centreAt(FLARE_AT);
  const travel = 1 - Math.exp(-age * 1.1);
  const life = 3.5 + hash2(index, 4, 3) * 3;
  const twinkle = 0.6 + 0.4 * Math.sin(age * 9 + index);
  return {
    x: centre.x + Math.cos(angle) * speed * travel * 1.5,
    y: centre.y + Math.sin(angle) * speed * travel + age * 0.02,
    z: lift * travel,
    alpha: clamp01(1 - age / life) * twinkle * easeInOut(age / 0.25),
  };
}

/** The shock ring: radius and opacity, expanding after the flare. */
export function ringAt(t: number): { radius: number; alpha: number } {
  const s = sinceFlare(t) - 1;
  if (s < 0) return { radius: 0, alpha: 0 };
  const p = clamp01(s / 5);
  return {
    radius: 0.2 + 3.2 * (1 - Math.pow(1 - p, 2.4)),
    alpha: (1 - p) * (1 - p) * 0.8,
  };
}

/** Background dust: tiny motes that circle the pair at different radii and speeds. */
export interface Mote {
  radius: number;
  angle0: number;
  turns: number;
  height: number;
  size: number;
  warmth: number;
}

export function makeMotes(count = 90): Mote[] {
  const motes: Mote[] = [];
  for (let i = 0; i < count; i++) {
    const r = (k: number) => hash2(i, k, 11);
    motes.push({
      radius: mix(0.55, 2.6, Math.sqrt(r(1))),
      angle0: r(2) * Math.PI * 2,
      // Whole turns per loop, so the motes never jump. Inner ones go round more often.
      turns: (r(3) < 0.5 ? 1 : -1) * Math.max(1, Math.round(mix(3, 1, r(1)))),
      height: (r(4) - 0.5) * 1.6,
      size: mix(0.5, 1, r(5)),
      warmth: r(6),
    });
  }
  return motes;
}

export function motePosition(mote: Mote, t: number): Vec3 {
  const angle = mote.angle0 + (wrap(t) / LOOP) * Math.PI * 2 * mote.turns;
  // The flare pushes the dust outward a little and it settles back.
  const push = 1 + 0.12 * flareAt(t) + 0.04 * closenessAt(t);
  const radius = mote.radius * push;
  const c = centreAt(t);
  return {
    x: c.x + Math.cos(angle) * radius * 1.25,
    y: c.y + Math.sin(angle) * radius * 0.45 + mote.height * 0.3,
    z: Math.sin(angle) * radius * 0.6 + mote.height * 0.4,
  };
}

/** Sky colours (hex) for the top and the horizon of the backdrop. */
export const SKY = {
  top: 0x070817,
  bottom: 0x1b1238,
  flareTop: 0x1a1030,
  flareBottom: 0x40204f,
} as const;

/** 0 in the calm sky, 1 when the flare has warmed the whole sky. */
export function skyWarmthAt(t: number): number {
  return 0.55 * flareAt(t) + 0.15 * closenessAt(t);
}

/** Which phase is in progress, for tests and for the still. */
export function phaseNameAt(t: number): string {
  return phaseAt(PHASES, t).name;
}
