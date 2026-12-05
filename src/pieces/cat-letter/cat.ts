import { easeInOut, mix, type Phase } from '../../ascii/helpers';

/** A long doze, an ear flick, a slow stretch, then the cat curls up again. */
export const PHASES: readonly Phase[] = [
  { name: 'asleep', seconds: 12 },
  { name: 'ear', seconds: 7 },
  { name: 'stretch', seconds: 10 },
  { name: 'settle', seconds: 7 },
];

export const PERIOD = PHASES.reduce((sum, phase) => sum + phase.seconds, 0);
/** A composed moment for reduced motion: the cat curled up, mid breath. */
export const STILL_TIME = 9;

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

const STRETCH: Keys = [
  [0, 0],
  [20, 0],
  [23.5, 1],
  [26.5, 1],
  [29.5, 0],
  [36, 0],
];

/** How far the cat has stretched, 0 curled up to 1 front paws out and back arched. */
export function stretchAt(t: number): number {
  return track(STRETCH, t);
}

/** Slow breathing, −1 to 1. It deepens a little around the stretch. */
export function breathAt(t: number): number {
  const time = wrap(t);
  const period = time > 20 && time < 30 ? 5.5 : 4;
  return Math.sin((time / period) * Math.PI * 2 * (period === 4 ? 1 : 1));
}

/** A quick flick: a pulse starts at `at` and lasts `length` seconds, 0–1. */
function pulse(time: number, at: number, length: number): number {
  const u = (time - at) / length;
  return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI) ** 2;
}

/** Ear flicks as [near ear, far ear], each 0–1. The far ear twitches twice, then the near one. */
export function earsAt(t: number): readonly [number, number] {
  const time = wrap(t);
  const far = Math.max(pulse(time, 14, 0.4), pulse(time, 14.7, 0.4));
  const near = pulse(time, 17, 0.5);
  return [near, far];
}

/** Gentle tail sway, −1 to 1; it swishes a little more as the cat settles. */
export function tailAt(t: number): number {
  const time = wrap(t);
  const swish = 0.25 + 0.75 * pulse(time, 29, 6);
  return Math.sin(time * 1.4) * swish;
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
