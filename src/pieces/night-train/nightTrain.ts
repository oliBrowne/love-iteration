import { clamp01, easeInOut, mix, type Phase } from '../../ascii/helpers';

/** The night is quiet, a train arrives, the moon breaks through as it crosses, then it fades away. */
export const PHASES: readonly Phase[] = [
  { name: 'quiet', seconds: 6 },
  { name: 'arrive', seconds: 10 },
  { name: 'cross', seconds: 12 },
  { name: 'away', seconds: 8 },
];

export const PERIOD = PHASES.reduce((sum, phase) => sum + phase.seconds, 0);

/** Frame units (y down). The rails sit on a stone viaduct above a river. */
export const RAIL_Y = 0.64;
export const DECK_Y = 0.675;
export const WATER_Y = 0.77;
export const SPAN = 0.26;

/** Train layout, measured back from the front of the engine. */
export const LOCO_LEN = 0.2;
export const CAR_LEN = 0.16;
export const CAR_GAP = 0.012;
export const CARS = 4;
export const TRAIN_LENGTH = LOCO_LEN + CARS * (CAR_LEN + CAR_GAP);
/** The train is drawn this much larger than its measurements, so it is the subject of the scene. */
export const ZOOM = 1.5;
/** The train is on its way between these times (seconds into the loop). */
export const RUN_START = 4;
export const RUN_END = 34;
const HEAD_FROM = -1.05;
const HEAD_TO = 1.05 + TRAIN_LENGTH * ZOOM;

export function wrap(t: number): number {
  return Number.isFinite(t) ? ((t % PERIOD) + PERIOD) % PERIOD : 0;
}

type Keys = readonly (readonly [number, number])[];

/** Eases between keyed values (time, value). Same value at both ends means no seam. */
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

/** How much cloud hides the moon: heavy at the edges of the loop, clear while the train crosses. */
export function cloudCover(t: number): number {
  return track(
    [
      [0, 0.8],
      [8, 0.7],
      [14, 0],
      [26, 0],
      [32, 0.6],
      [PERIOD, 0.8],
    ],
    t,
  );
}

/** How much the moon lights the land: soft before the clouds part, silver once they do. */
export function moonLight(t: number): number {
  return 0.35 + 0.65 * (1 - cloudCover(t) / 0.8);
}

/** Where the front of the engine is. It rolls in slowly, cruises, and eases away. */
export function headX(t: number): number {
  const k = clamp01((wrap(t) - RUN_START) / (RUN_END - RUN_START));
  return mix(HEAD_FROM, HEAD_TO, 0.5 * k + 0.5 * easeInOut(k));
}

/** 0 when the train is not running (so no smoke), 1 while it is. */
export function running(t: number): number {
  const time = wrap(t);
  const edge = (k: number) => k * k * (3 - 2 * k);
  return (
    edge(clamp01((time - RUN_START) / 1.5)) *
    edge(clamp01((RUN_END - time) / 1.5))
  );
}

/** A composed moment for reduced motion: the train is mid-crossing under a clear moon. */
export const STILL_TIME = 17;

export const PUFFS = 10;
const PUFF_LIFE = 4;

export interface Puff {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  age: number;
}

/** Smoke from the chimney. A puff is left in the air where it was made, so it trails behind. */
export function puffAt(i: number, t: number): Puff {
  const q = wrap(t) / PUFF_LIFE + i / PUFFS;
  const cycle = Math.floor(q);
  const age = q - cycle;
  const born = t - age * PUFF_LIFE;
  const jitter = hashUnit(i, ((cycle % 9) + 9) % 9);
  const fadeIn = clamp01(age / 0.1);
  return {
    x: headX(born) - 0.03 * ZOOM - age * 0.1 + (jitter - 0.5) * 0.04,
    y:
      RAIL_Y -
      0.14 * ZOOM -
      age * 0.26 -
      0.025 * Math.sin(age * 5 + jitter * 6),
    radius: 0.02 + 0.055 * age,
    alpha: Math.pow(1 - age, 1.3) * fadeIn * running(born),
    age,
  };
}

/** The engine blows its whistle: a few quick white puffs of steam, once, as the moon breaks through. */
export const WHISTLE_AT = 12.5;
export const WHISTLE_PUFFS = 4;
const WHISTLE_LIFE = 2.2;

export function whistlePuff(i: number, t: number): Puff {
  const born = WHISTLE_AT + i * 0.28;
  const age = clamp01((wrap(t) - born) / WHISTLE_LIFE);
  const live = wrap(t) >= born && age < 1;
  const jitter = hashUnit(i + 40, 5);
  // Drawn where the whistle was when the puff was made, so it hangs behind the moving engine.
  const bornX = headX(born) - 0.105 * ZOOM;
  return {
    x: bornX - age * 0.12 + (jitter - 0.5) * 0.02,
    y: RAIL_Y - 0.09 * ZOOM - age * 0.2,
    radius: 0.012 + 0.03 * age,
    alpha: live ? Math.pow(1 - age, 1.2) * clamp01(age / 0.05) : 0,
    age: Math.min(age, 1),
  };
}

function hashUnit(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The state of one carriage window: lit or dim, who is at it, and its warmth. */
export function windowState(
  car: number,
  win: number,
): { lit: number; person: boolean; rose: boolean } {
  const h = hashUnit(car * 7 + 1, win * 13 + 3);
  return {
    lit: h > 0.12 ? 0.75 + 0.25 * hashUnit(win, car + 9) : 0.12,
    person: h > 0.5 && h < 0.85,
    // One window near the back glows rose.
    rose: car === CARS - 1 && win === 1,
  };
}

/** A shooting star late in the loop: where its head is, and how bright. */
export function shootingStar(t: number): {
  x: number;
  y: number;
  fade: number;
} {
  const k = clamp01((wrap(t) - 27) / 1.4);
  return {
    x: mix(-0.35, 0.12, k),
    y: mix(0.07, 0.27, k),
    fade: k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI),
  };
}

/** Soft 0–1 cover for an ellipse centred at the origin with radii rx, ry. */
export function ellipseCover(
  dx: number,
  dy: number,
  rx: number,
  ry: number,
  edge = 0.14,
): number {
  return clamp01((1 - Math.hypot(dx / rx, dy / ry)) / edge);
}
