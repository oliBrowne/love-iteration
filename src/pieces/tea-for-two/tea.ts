import { easeInOut, mix, type Phase } from '../../ascii/helpers';

/** Two cups steep, their steam leans together, the curls meet in a small heart, then part. */
export const PHASES: readonly Phase[] = [
  { name: 'steep', seconds: 9 },
  { name: 'lean', seconds: 9 },
  { name: 'meet', seconds: 5 },
  { name: 'part', seconds: 9 },
];

export const PERIOD = PHASES.reduce((sum, phase) => sum + phase.seconds, 0);
/** How far each cup sits from the middle. */
export const CUP_X = 0.2;

/** A composed moment for reduced motion: the curls have just met. */
export const STILL_TIME = 19;

function wrap(t: number): number {
  return Number.isFinite(t) ? ((t % PERIOD) + PERIOD) % PERIOD : 0;
}

type Keys = readonly (readonly [number, number])[];

/** Eases between keyed values (time, value). The loop has no seam if the end key equals the start. */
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

const LEAN: Keys = [
  [0, 0],
  [9, 0],
  [17, 1],
  [21, 1],
  [28, 0],
  [PERIOD, 0],
];

/** How far the two steam columns have leaned toward each other: 0 apart, 1 joined. */
export function leanAt(t: number): number {
  return track(LEAN, t);
}

const HEART: Keys = [
  [0, 0],
  [17.2, 0],
  [18.6, 1],
  [20.2, 1],
  [22.5, 0],
  [PERIOD, 0],
];

/** The small heart of light where the curls meet: 0 hidden, 1 glowing. */
export function heartAt(t: number): number {
  return track(HEART, t);
}

/** Soft 0–1 cover for an ellipse centred at the origin with radii rx, ry. */
export function ellipseCover(
  dx: number,
  dy: number,
  rx: number,
  ry: number,
  edge = 0.14,
): number {
  const d = Math.hypot(dx / rx, dy / ry);
  return Math.max(0, Math.min(1, (1 - d) / edge));
}

/** Implicit heart shape: negative inside, positive outside. Roughly ±1.2 wide, y up. */
export function heartShape(x: number, y: number): number {
  const a = x * x + y * y - 1;
  return a * a * a - x * x * y * y * y;
}

/**
 * Where one steam strand sits sideways at a height above its cup.
 * `side` is −1 for the left cup and 1 for the right, `strand` 0 or 1 (the two twist around each other).
 * `h` runs 0 at the cup to 1 at the top; `lean` pulls the column toward the middle.
 */
export function strandX(
  side: number,
  strand: number,
  h: number,
  t: number,
  lean: number,
): number {
  const cupX = side * CUP_X;
  const rise = Math.min(1, h / 0.55);
  const pull = lean * rise * rise * (3 - 2 * rise);
  const centre = cupX * (1 - pull);
  const phase =
    h * 9 -
    (t / PERIOD) * Math.PI * 2 * 8 +
    (side > 0 ? 1.7 : 0) +
    strand * Math.PI;
  const amp = 0.012 + 0.04 * Math.min(1, h * 1.4);
  return centre + amp * Math.sin(phase);
}
