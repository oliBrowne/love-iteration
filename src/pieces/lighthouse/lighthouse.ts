import { clamp01, easeInOut, mix, type Phase } from '../../ascii/helpers';

/** Dusk gathers, the beam sweeps, a far-off boat is lit and answers, then slips away. */
export const PHASES: readonly Phase[] = [
  { name: 'dusk', seconds: 8 },
  { name: 'sweep', seconds: 10 },
  { name: 'answer', seconds: 9 },
  { name: 'pass', seconds: 9 },
];

export const PERIOD = PHASES.reduce((sum, phase) => sum + phase.seconds, 0);
/** Seconds for the beam to swing out and back. It divides PERIOD, so the loop has no seam. */
export const SWEEP_SECONDS = 9;
/** Where the lamp sits and where the sea meets the sky (frame units, y down). */
export const LAMP = { x: -0.26, y: 0.3 };
export const HORIZON = 0.5;

export function wrap(t: number): number {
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

/** How deep the dusk is: 0 rosy and pale, 1 night blue. Eased, and the same at both ends of the loop. */
export function nightAt(t: number): number {
  return track(
    [
      [0, 0.3],
      [14, 1],
      [26, 1],
      [PERIOD, 0.3],
    ],
    t,
  );
}

/** How brightly the lamp burns: it warms up through the dusk and stays strong. */
export function beamPower(t: number): number {
  return track(
    [
      [0, 0.55],
      [8, 1],
      [30, 1],
      [PERIOD, 0.55],
    ],
    t,
  );
}

/** Where the beam lands on the sea, left to right and back. */
export function beamTargetX(t: number): number {
  return 0.2 + 0.32 * Math.sin(((2 * Math.PI) / SWEEP_SECONDS) * wrap(t) - 1.2);
}

/** Where the boat sits along the horizon, drifting slowly toward the lighthouse. */
export function boatX(t: number): number {
  return mix(0.46, 0.02, wrap(t) / PERIOD);
}

/** The boat fades in over the horizon haze and out again, so the loop has no jump. */
export function boatVisible(t: number): number {
  const time = wrap(t);
  const edge = (k: number) => k * k * (3 - 2 * k);
  return edge(clamp01(time / 3)) * edge(clamp01((PERIOD - time) / 3));
}

function hit(t: number): number {
  const d = Math.abs(beamTargetX(t) - boatX(t));
  const k = clamp01(1 - d / 0.09);
  return k * k * (3 - 2 * k);
}

/** How lit the boat is: flashes as the beam crosses it and fades over about a second. */
export function boatLight(t: number): number {
  let best = 0;
  for (let k = 0; k < 10; k++) {
    best = Math.max(best, hit(t - k * 0.15) * Math.exp(-k * 0.3));
  }
  return best * boatVisible(t);
}

/** The boat's own lantern answers a moment after the beam finds it. */
export function answerAt(t: number): number {
  return clamp01((boatLight(t - 0.3) - 0.35) * 1.6);
}

export const GULL_COUNT = 3;

/** Gulls cross from right to left late in the loop and are gone before it restarts. */
export function gullFlight(t: number): {
  x: number;
  y: number;
  flap: number;
  visible: number;
} {
  const time = wrap(t);
  const k = clamp01((time - 27) / 8);
  const edge = (v: number) => v * v * (3 - 2 * v);
  return {
    x: mix(0.75, -0.55, k),
    y: 0.2 + 0.05 * Math.sin(k * Math.PI * 2),
    flap: time * 7,
    visible:
      k <= 0 || k >= 1
        ? 0
        : edge(clamp01(k / 0.12)) * edge(clamp01((1 - k) / 0.12)),
  };
}

/** A composed moment for reduced motion: the beam is on the boat. */
export const STILL_TIME = 19.9;

/** Soft 0–1 cover for an ellipse centred at the origin with radii rx, ry. */
export function ellipseCover(
  dx: number,
  dy: number,
  rx: number,
  ry: number,
  edge = 0.14,
): number {
  const d = Math.hypot(dx / rx, dy / ry);
  return clamp01((1 - d) / edge);
}

/**
 * How much of the beam covers a point: 0 outside, up to 1 on its centre line.
 * The beam runs from the lamp to `targetX` on the horizon and thins with distance.
 */
export function beamCover(px: number, py: number, targetX: number): number {
  const dx = targetX - LAMP.x;
  const dy = HORIZON - LAMP.y;
  const len = Math.hypot(dx, dy);
  const vx = px - LAMP.x;
  const vy = py - LAMP.y;
  const along = (vx * dx + vy * dy) / (len * len);
  if (along < 0 || along > 1.08) return 0;
  const perp = (vx * dy - vy * dx) / len;
  const half = 0.005 + 0.011 * along;
  const side = Math.exp(-((perp / half) ** 2));
  const reach = 1 - clamp01((along - 0.92) / 0.16);
  return side * (1 - 0.45 * along) * reach;
}
