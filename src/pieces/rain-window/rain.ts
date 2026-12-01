import { easeInOut, mix, type Phase } from '../../ascii/helpers';

/** A drizzle, a downpour with a flash of lightning, then the glass fogs and a heart is wiped in it. */
export const PHASES: readonly Phase[] = [
  { name: 'drizzle', seconds: 8 },
  { name: 'downpour', seconds: 8 },
  { name: 'fog', seconds: 8 },
  { name: 'heart', seconds: 8 },
];

export const PERIOD = PHASES.reduce((sum, phase) => sum + phase.seconds, 0);
/** A composed moment for reduced motion: fogged glass with the heart wiped clear. */
export const STILL_TIME = 26.5;

export type Rgb = readonly [number, number, number];

export type Keys = readonly (readonly [number, number])[];

function wrap(t: number): number {
  return Number.isFinite(t) ? ((t % PERIOD) + PERIOD) % PERIOD : 0;
}

/** Eases between keyed values (time, value). Times wrap, so the loop has no seam. */
export function track(keys: Keys, t: number): number {
  const time = wrap(t);
  let before = keys[0];
  for (const key of keys) {
    if (key[0] <= time) before = key;
    else {
      if (!before) return key[1];
      const span = key[0] - before[0];
      const k = span > 0 ? easeInOut((time - before[0]) / span) : 1;
      return mix(before[1], key[1], k);
    }
  }
  return before ? before[1] : 0;
}

const RAIN: Keys = [
  [0, 0.35],
  [6, 0.45],
  [10, 1],
  [16, 0.85],
  [21, 0.3],
  [27, 0.2],
  [32, 0.35],
];
const FOG: Keys = [
  [0, 0],
  [16, 0],
  [22, 0.9],
  [28.5, 0.9],
  [32, 0],
];

/** How hard it is raining, 0.2 (a few drops) to 1 (a downpour). */
export function rainAt(t: number): number {
  return track(RAIN, t);
}

/** How much the glass has fogged over, 0 clear to 1 milky. */
export function fogAt(t: number): number {
  return track(FOG, t);
}

/** Seconds into the loop when the lightning flickers: two quick pulses. */
export const FLASH_AT = 14.2;
const PULSES: readonly (readonly [number, number, number])[] = [
  [0, 0.22, 1],
  [0.38, 0.6, 0.75],
];

/** 0–1 brightness of a distant lightning flash lighting the whole street. */
export function flashAt(t: number): number {
  const local = wrap(t) - FLASH_AT;
  let best = 0;
  for (const [start, length, power] of PULSES) {
    const u = (local - start) / length;
    if (u >= 0 && u <= 1) best = Math.max(best, power * (1 - u) * (1 - u));
  }
  return best;
}

/** How much of the heart has been wiped, 0 to 1. It is drawn upward from the point. */
export function heartAt(t: number): number {
  const u = (wrap(t) - 23.5) / 3;
  return u <= 0 ? 0 : u >= 1 ? 1 : easeInOut(u);
}

/** Soft 0–1 cover of a heart centred at the origin (in units of its half-width). */
export function heartShape(x: number, y: number): number {
  // y points up; the heart spans about -1 to 1.6 vertically.
  const d = Math.hypot(x, y - Math.sqrt(Math.abs(x)));
  return Math.max(0, Math.min(1, (1 - d) / 0.14));
}
