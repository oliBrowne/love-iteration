import {
  clamp01,
  easeInOut,
  hash2,
  mix,
  type Phase,
} from '../../ascii/helpers';

/** The loop, in seconds. Everything below is periodic in this, so it has no seam. */
export const LOOP = 36;
const TAU = Math.PI * 2;

export const PHASES: readonly Phase[] = [
  { name: 'glide', seconds: 14 },
  { name: 'scatter', seconds: 8 },
  { name: 'regroup', seconds: 8 },
  { name: 'drift', seconds: 6 },
];

/** Seconds into the loop at which the flock scatters most widely on its own. */
export const SCATTER_AT = 18;

/** Nine paper cranes in the flock, plus one gold crane that visits it once per loop. */
export const FLOCK_COUNT = 9;
export const GOLD_INDEX = FLOCK_COUNT;
export const CRANE_COUNT = FLOCK_COUNT + 1;
export const CLOUD_COUNT = 5;
export const FLECK_COUNT = 70;

const wrap = (t: number) => ((t % LOOP) + LOOP) % LOOP;

export type Rgb = readonly [number, number, number];

const hexToRgb = (hex: number): Rgb => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];

const lerpRgb = (a: Rgb, b: Rgb, k: number): [number, number, number] => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

interface SkyKey {
  t: number;
  top: number;
  bottom: number;
  sun: number;
}

const SKY_KEYS: readonly SkyKey[] = [
  { t: 0, top: 0xb4c3e8, bottom: 0xffd8c0, sun: 0xffd6a8 },
  { t: 12, top: 0x93c2ee, bottom: 0xfff0dc, sun: 0xfff2d6 },
  { t: 24, top: 0xa3add9, bottom: 0xffd2b2, sun: 0xffc99a },
  { t: 31, top: 0x7a6fae, bottom: 0xf4a9a2, sun: 0xff9f8a },
];

export interface SkyState {
  top: Rgb;
  bottom: Rgb;
  sun: Rgb;
}

/** Sky colours through the loop. The last key blends back into the first. */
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
    sun: lerpRgb(hexToRgb(a.sun), hexToRgb(b.sun), k),
  };
}

/** A bell: 0 almost always, 1 when the flock scatters by itself. */
export function scatterAt(t: number): number {
  const d = (wrap(t) - SCATTER_AT) / 3.4;
  return Math.exp(-d * d);
}

export interface Flock {
  x: number;
  z: number;
  /** Direction of travel, radians; forward is (sin, cos) in the x–z plane. */
  heading: number;
  /** Lean into the turn, radians. */
  bank: number;
}

const RADIUS_X = 3.0;
const RADIUS_Z = 0.7;
const CENTER_Z = -1.2;

/** The flock's loose circuit around the middle of the sky, once per loop. */
export function flockAt(t: number): Flock {
  const a = (wrap(t) / LOOP) * TAU;
  const x = Math.cos(a) * RADIUS_X;
  const z = CENTER_Z + Math.sin(a) * RADIUS_Z;
  const dx = -Math.sin(a) * RADIUS_X;
  const dz = Math.cos(a) * RADIUS_Z;
  return {
    x,
    z,
    heading: Math.atan2(dx, dz),
    bank: -0.28 * Math.sin(a * 2 + 0.6) - 0.12,
  };
}

export interface CranePose {
  /** Position in the flock's own frame (x to its right, z ahead). */
  x: number;
  y: number;
  z: number;
  /** Extra yaw, radians, away from the flock's heading. */
  yaw: number;
  bank: number;
  /** Wing angle above flat, radians. */
  flap: number;
}

/** Where each crane sits in the loose V: the leader first, then pairs falling behind. */
export function formationSlot(i: number): { x: number; z: number } {
  if (i === 0) return { x: 0, z: 0 };
  const row = Math.ceil(i / 2);
  const side = i % 2 === 1 ? -1 : 1;
  return {
    x: side * (0.8 * row + 0.12 * (hash2(i, 1, 3) - 0.5)),
    z: -1.05 * row + 0.25 * (hash2(i, 2, 3) - 0.5),
  };
}

/** Which way a crane flies off when the flock scatters: roughly outward, never twice alike. */
export function scatterVector(
  i: number,
  amount: number,
): { x: number; y: number; z: number } {
  const angle = i * 2.399 + hash2(i, 5, 9) * 0.8;
  const reach = (1.5 + 1.3 * hash2(i, 6, 9)) * amount;
  return {
    x: Math.cos(angle) * reach,
    y: (0.35 + 1.1 * hash2(i, 7, 9) - 0.2) * amount,
    z: Math.sin(angle) * reach * 0.8,
  };
}

/** How wide the wings flap: mostly glides, with short unhurried bursts of flapping. */
export function flapAt(i: number, t: number): number {
  const gate = clamp01(
    (Math.sin((wrap(t) / LOOP) * TAU * 3 + i * 1.3) - 0.2) * 2,
  );
  const beat = Math.sin((wrap(t) / LOOP) * TAU * 30 + i * 2);
  return 0.2 + gate * 0.55 * beat;
}

/** Seconds into the visit: it swoops in (0–8), flies at the front (8–20), then peels off (20–28). */
const visitTime = (t: number) => (wrap(t) - 30 + LOOP) % LOOP;

/** 0 when the gold crane is away, 1 while it flies with the flock; eased in and out. */
export function goldPresence(t: number): number {
  const u = visitTime(t);
  if (u < 8) return easeInOut(u / 8);
  if (u < 20) return 1;
  if (u < 28) return 1 - easeInOut((u - 20) / 8);
  return 0;
}

/** The gold crane in the flock's frame: arrives from ahead and above, leads, then climbs away. */
function goldPose(t: number): CranePose {
  const u = visitTime(t);
  const p = goldPresence(t);
  const away = u < 20 ? { x: -5, y: 2.6, z: 5 } : { x: 6, y: 3.6, z: 6 };
  const tt = (wrap(t) / LOOP) * TAU;
  return {
    x: mix(away.x, 0, p) + 0.08 * Math.sin(tt * 4),
    y: mix(away.y, 0.7, p) + 0.12 * Math.sin(tt * 3 + 1),
    z: mix(away.z, 1.5, p),
    yaw: (u < 20 ? 0.5 : -0.4) * (1 - p),
    bank: 0.2 * Math.sin(tt * 4) + (u < 20 ? -0.4 : 0.4) * (1 - p),
    flap: 0.35 + 0.5 * (1 - p * 0.6) * Math.sin(tt * 30),
  };
}

/** The pose of one crane at time `t`, `scatter` being 0 (in formation) to 1 (flown apart). */
export function cranePose(i: number, t: number, scatter: number): CranePose {
  if (i === GOLD_INDEX) return goldPose(t);
  // The V opens a little to make room while the gold crane leads.
  const open = 1 + 0.18 * goldPresence(t);
  const base = formationSlot(i);
  const slot = { x: base.x * open, z: base.z };
  const k = easeInOut(clamp01(scatter));
  const s = scatterVector(i, k);
  const tt = (wrap(t) / LOOP) * TAU;
  const wobble = 0.5 + 0.5 * k;
  return {
    x: slot.x + s.x + 0.1 * wobble * Math.sin(tt * 4 + i * 1.7),
    y:
      0.18 * Math.sin(tt * 3 + i * 2.1) +
      0.06 * Math.sin(tt * 7 + i) +
      s.y +
      (base.x > 0 ? 0.3 : base.x < 0 ? 0.1 : 0.45) * (1 - k),
    z: slot.z + s.z + 0.08 * wobble * Math.sin(tt * 5 + i * 0.9),
    yaw: Math.atan2(s.x, 1.2 + s.z * 0.4) * 0.6 * k,
    bank:
      0.18 * Math.sin(tt * 4 + i * 1.7 + 1.2) +
      (k > 0 ? 0.5 * k * Math.sin(i * 3.1) : 0),
    flap: flapAt(i, t),
  };
}

export interface Cloud {
  x: number;
  y: number;
  z: number;
}

/** Clouds slide slowly across and wrap round, once per loop. */
export function cloudAt(i: number, t: number): Cloud {
  const span = 30;
  const start = hash2(i, 11, 5) * span;
  const x =
    ((((start + (wrap(t) / LOOP) * span * (i % 2 === 0 ? 1 : -1) + 15) % span) +
      span) %
      span) -
    15;
  return {
    x,
    y: 1.6 + 2.2 * hash2(i, 12, 5),
    z: -8 - 5 * hash2(i, 13, 5),
  };
}

export interface Fleck {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

/** Tiny bright flecks of paper dust that rise slowly and fade at the ends. */
export function fleckAt(i: number, t: number): Fleck {
  const laps = 1 + Math.floor(hash2(i, 21, 5) * 3);
  const p = (hash2(i, 22, 5) + (wrap(t) / LOOP) * laps) % 1;
  return {
    x: (hash2(i, 23, 5) - 0.5) * 9 + 0.3 * Math.sin(p * TAU * 2 + i),
    y: -2 + p * 6,
    z: -4 * hash2(i, 24, 5),
    alpha: Math.sin(p * Math.PI) * (0.35 + 0.5 * hash2(i, 25, 5)),
  };
}

type Tri = readonly [number, number, number];

export interface CraneParts {
  /** Body, neck, head and tail, flat triangles. */
  body: readonly Tri[][];
  /** One wing, on the right-hand side; mirror it for the left. */
  wing: readonly Tri[][];
}

const tri = (a: Tri, b: Tri, c: Tri): Tri[] => [a, b, c];

/**
 * A folded crane as a handful of flat triangles, +z forward, +x to its right, in metres-ish
 * units with a wingspan near 0.85. Kept as plain data so it can be tested.
 */
export function craneParts(): CraneParts {
  const top: Tri = [0, 0.08, 0];
  const belly: Tri = [0, -0.1, 0.02];
  const nose: Tri = [0, 0.0, 0.2];
  const rear: Tri = [0, 0.0, -0.2];
  const left: Tri = [-0.08, 0.0, 0.0];
  const right: Tri = [0.08, 0.0, 0.0];
  const body = [
    tri(top, left, nose),
    tri(top, nose, right),
    tri(top, rear, left),
    tri(top, right, rear),
    tri(belly, nose, left),
    tri(belly, right, nose),
    tri(belly, left, rear),
    tri(belly, rear, right),
    // Neck rising and the head with its small beak.
    tri([-0.035, 0.02, 0.17], [0.035, 0.02, 0.17], [0, 0.2, 0.33]),
    tri([-0.02, 0.17, 0.3], [0.02, 0.17, 0.3], [0, 0.2, 0.44]),
    tri([-0.02, 0.17, 0.3], [0, 0.2, 0.44], [0, 0.16, 0.34]),
    // Tail folded up.
    tri([-0.035, 0.0, -0.17], [0.035, 0.0, -0.17], [0, 0.12, -0.4]),
  ];
  // The wing is folded along a crease: a light leading panel and a darker trailing one.
  const wing = [
    tri([0.02, 0.04, 0.1], [0.02, 0.04, -0.14], [0.26, 0.07, -0.08]),
    tri([0.02, 0.04, 0.1], [0.26, 0.07, -0.08], [0.3, 0.06, 0.02]),
    tri([0.26, 0.07, -0.08], [0.02, 0.04, -0.14], [0.5, 0.1, -0.24]),
    tri([0.26, 0.07, -0.08], [0.5, 0.1, -0.24], [0.3, 0.06, 0.02]),
  ];
  return { body, wing };
}

/** Flattens triangles into a position array ready for a BufferGeometry. */
export function flattenTriangles(triangles: readonly Tri[][]): Float32Array {
  const out = new Float32Array(triangles.length * 9);
  triangles.forEach((t, n) => {
    t.forEach((v, k) => {
      out.set(v, n * 9 + k * 3);
    });
  });
  return out;
}

/** How light each flat triangle is, 0.7 (in shadow) to 1.1 (catching the light): fold lines. */
export function triangleShade(group: 'body' | 'wing', index: number): number {
  if (group === 'wing') return [1.08, 0.94, 0.78, 0.88][index % 4] ?? 1;
  return (
    [1.1, 0.95, 0.82, 0.74, 0.7, 0.8, 0.88, 0.78, 1.05, 0.98, 0.9, 0.85][
      index % 12
    ] ?? 1
  );
}

/** The same shades as vertex colours (grey, three numbers per vertex). */
export function shadeColours(
  group: 'body' | 'wing',
  triangles: number,
): Float32Array {
  const out = new Float32Array(triangles * 9);
  for (let n = 0; n < triangles; n++)
    out.fill(triangleShade(group, n), n * 9, n * 9 + 9);
  return out;
}

/** Where a crane is in the world at time `t` (flock circuit plus its place in the V). */
export function craneWorld(
  i: number,
  t: number,
  scatter: number,
): { x: number; y: number; z: number } {
  const flock = flockAt(t);
  const pose = cranePose(i, t, scatter);
  const sin = Math.sin(flock.heading);
  const cos = Math.cos(flock.heading);
  return {
    x: flock.x + pose.x * cos + pose.z * sin,
    y: 0.3 + pose.y,
    z: flock.z - pose.x * sin + pose.z * cos,
  };
}

export const TRAIL_POINTS = 30;
/** Cranes that leave a ribbon of colour behind them. */
export const TRAIL_CRANES: readonly number[] = [0, 3, 4, 7, 8, GOLD_INDEX];

/** Warm rose light that comes up as the loop moves into dusk: 0 by day, 1 at dusk. */
export function duskAt(t: number): number {
  return (
    easeInOut(clamp01((wrap(t) - 22) / 8)) *
    (1 - easeInOut(clamp01((wrap(t) - 32) / 4)))
  );
}

/** Half-height of a ribbon at point `k` of `TRAIL_POINTS`: full near the crane, thin at the tail. */
export function ribbonHalfWidth(k: number): number {
  return 0.075 * (1 - k / (TRAIL_POINTS - 1)) ** 1.3;
}

/** How strongly a ribbon shows at point `k`, 1 at the crane to 0 at the tail. */
export function ribbonStrength(k: number): number {
  return (1 - k / (TRAIL_POINTS - 1)) ** 1.5;
}
