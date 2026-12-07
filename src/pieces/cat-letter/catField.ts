import type { Field, FieldSample } from '../../ascii/field';
import { clamp01, fbm, hash2, mix, valueNoise } from '../../ascii/helpers';
import {
  PERIOD,
  breathAt,
  earsAt,
  ellipseCover,
  stretchAt,
  tailAt,
} from './cat';

type Rgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const LAMP = { x: -0.32, y: 0.1 };
const PAPER: Rgb = [226, 212, 184];
const INK: Rgb = [92, 70, 80];
const GINGER: Rgb = [230, 150, 82];
const CREAM: Rgb = [248, 220, 176];
const STRIPE: Rgb = [168, 94, 52];
const SEAL: Rgb = [206, 74, 96];
const LIGHT: readonly [number, number, number] = [-0.4, -0.6, 0.7];

// Time-only values are the same for every cell, so work them out once per frame.
let frameKey = Number.NaN;
let frameAspect = Number.NaN;
let u = 0;
let breath = 0;
let stretch = 0;
let earNear = 0;
let earFar = 0;
let tail = 0;
let scale = 1;
function prepare(t: number, aspect: number): void {
  if (t === frameKey && aspect === frameAspect) return;
  frameKey = t;
  frameAspect = aspect;
  u = (((t % PERIOD) + PERIOD) % PERIOD) / PERIOD;
  breath = breathAt(t);
  stretch = stretchAt(t);
  [earNear, earFar] = earsAt(t);
  tail = tailAt(t);
  scale = Math.min(1, aspect / 0.85);
}

function over(
  base: FieldSample,
  brightness: number,
  colour: Rgb,
  cover: number,
): FieldSample {
  const k = clamp01(cover);
  return {
    brightness: mix(base.brightness, brightness, k),
    r: mix(base.r, colour[0], k),
    g: mix(base.g, colour[1], k),
    b: mix(base.b, colour[2], k),
  };
}

function tint(
  base: FieldSample,
  amount: number,
  colour: Rgb,
  lift: number,
): FieldSample {
  const k = clamp01(amount);
  return {
    brightness: clamp01(base.brightness + lift * k),
    r: mix(base.r, colour[0], k),
    g: mix(base.g, colour[1], k),
    b: mix(base.b, colour[2], k),
  };
}

/** Lambert-style shade on a rounded shape: 0 in shadow, 1 facing the lamp. */
function shade(dx: number, dy: number, rx: number, ry: number): number {
  const nx = dx / rx;
  const ny = dy / ry;
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  return clamp01(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
}

/** The dark wooden desk with grain, lit by a lamp from the upper left. */
function desk(px: number, py: number): FieldSample {
  const grain = fbm(px * 2.5, py * 22, 3, 5);
  const lamp = Math.exp(-(((px - LAMP.x) ** 2 + (py - LAMP.y) ** 2) / 0.28));
  // A slanted patch of cool daylight through a window, with a cross of frame.
  const wx = px - 0.3 + 0.5 * (py - 0.2) + 0.012 * Math.sin(u * TAU);
  const wy = py - 0.2;
  const box =
    clamp01((0.17 - Math.abs(wx)) / 0.02) *
    clamp01((0.17 - Math.abs(wy)) / 0.02);
  const frame = clamp01(1 - Math.min(Math.abs(wx), Math.abs(wy)) / 0.012);
  const patch = box * (1 - 0.85 * frame) * (0.8 + 0.2 * grain);
  return {
    brightness: 0.16 + 0.12 * grain + 0.22 * lamp + 0.2 * patch,
    r: 74 + 60 * lamp + 70 * patch,
    g: 48 + 34 * lamp + 100 * patch,
    b: 38 + 18 * lamp + 130 * patch,
  };
}

/** The letter: cream paper with rows of unreadable ink, a rose wax seal, and a pencil. */
function letter(base: FieldSample, px: number, py: number): FieldSample {
  const angle = -0.1;
  const cx = px - 0.02;
  const cy = py - 0.6;
  const lx = cx * Math.cos(angle) - cy * Math.sin(angle);
  const ly = cx * Math.sin(angle) + cy * Math.cos(angle);
  let out = base;
  // A soft shadow under the paper.
  const sh = ellipseCover(lx - 0.012, ly - 0.02, 0.34, 0.25, 0.35);
  out = tint(out, sh * 0.55, [20, 14, 16], -0.12);
  const inside =
    clamp01((0.3 - Math.abs(lx)) / 0.012) *
    clamp01((0.22 - Math.abs(ly)) / 0.012);
  if (inside > 0) {
    const lamp = Math.exp(-(((px - LAMP.x) ** 2 + (py - LAMP.y) ** 2) / 0.5));
    const fibre = fbm(lx * 30, ly * 30, 2, 8);
    out = over(out, 0.3 + 0.16 * lamp + 0.05 * fibre, PAPER, inside);
    // Rows of ink: dashes of different lengths, like handwriting seen from far away.
    const row = Math.round((ly + 0.13) / 0.034);
    if (row >= 0 && row <= 8 && Math.abs(ly + 0.13 - row * 0.034) < 0.007) {
      const length = 0.45 + 0.5 * hash2(row, 1, 2);
      if (lx > -0.25 && lx < -0.25 + length * 0.5) {
        const stroke = valueNoise(lx * 55, row * 3, 4);
        out = over(out, 0.42, INK, inside * clamp01((stroke - 0.3) * 3) * 0.8);
      }
    }
    // A wax seal in the lower corner, with a tiny highlight.
    const sx = lx - 0.22;
    const sy = ly - 0.15;
    const seal = ellipseCover(sx, sy, 0.04, 0.04, 0.3);
    if (seal > 0) {
      const lit = shade(sx, sy, 0.04, 0.04);
      out = over(out, 0.45 + 0.4 * lit, SEAL, seal);
    }
  }
  // A pencil lying across the front edge of the desk.
  const along = ((px + 0.28) * 0.46 - (py - 0.86) * 0.03) / 0.2125;
  const across = Math.abs((px + 0.28) * 0.03 + (py - 0.86) * 0.46) / 0.46;
  if (along > 0 && along < 1 && across < 0.017) {
    const tip = along < 0.1;
    const band = along > 0.9;
    const edgeShade = 1 - 0.35 * (across / 0.017) ** 2;
    out = over(
      out,
      (tip ? 0.42 : band ? 0.8 : 0.85) * edgeShade,
      tip ? [70, 60, 60] : band ? [210, 120, 130] : [244, 200, 92],
      clamp01((0.017 - across) / 0.004),
    );
  }
  return out;
}

/** The sleeping cat: body, head with ears and shut eyes, tucked paws and a curled tail. */
function cat(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const s = stretch;
  const rise = 0.012 * breath;
  const bodyX = 0.04 + 0.05 * s;
  const bodyY = 0.56 - rise * 0.6;
  const rx = 0.25 * (1 + 0.02 * breath) + 0.1 * s;
  const ry = 0.125 * (1 + 0.05 * breath) - 0.02 * s;

  // Shadow cast on the paper by the cat.
  out = tint(
    out,
    ellipseCover(px - bodyX - 0.02, py - bodyY - 0.09, rx * 1.05, 0.09, 0.4) *
      0.5,
    [30, 20, 24],
    -0.15,
  );

  // Tail: curls around the front of the body and sways at its tip.
  const tailT = clamp01((px - (bodyX - 0.05)) / 0.36);
  const tailY =
    bodyY + 0.105 + 0.014 * Math.sin(tailT * 3) - 0.07 * s * tailT * tailT;
  const tailTip = tail * 0.012 * tailT;
  if (px > bodyX - 0.05 && px < bodyX + 0.33) {
    const d = Math.abs(py - (tailY + tailTip));
    const w = 0.034 * (1 - 0.35 * tailT);
    const c = clamp01((w - d) / 0.01);
    if (c > 0) {
      const ring = Math.abs(((px * 40) % 2) - 1) < 0.5 ? 0 : 1;
      out = over(out, 0.62 + 0.15 * (1 - d / w), ring ? STRIPE : GINGER, c);
    }
  }

  // The back: a rounded loaf, with a rear hump that arches during the stretch.
  const back = ellipseCover(px - bodyX, py - bodyY, rx, ry);
  const hump = ellipseCover(
    px - (bodyX + 0.16),
    py - (bodyY - 0.03 * s),
    0.12,
    0.12 + 0.04 * s,
  );
  // A dark outline so the cat reads against the paper.
  out = over(
    out,
    0.1,
    [34, 20, 18],
    Math.max(
      ellipseCover(px - bodyX, py - bodyY, rx * 1.06, ry * 1.1, 0.1),
      ellipseCover(
        px - (bodyX + 0.16),
        py - (bodyY - 0.03 * s),
        0.13,
        0.13 + 0.04 * s,
        0.1,
      ),
    ) * 0.85,
  );
  const cover = Math.max(back, hump);
  if (cover > 0) {
    const lit = shade(px - bodyX, py - bodyY, rx, ry * 1.1);
    const stripes = valueNoise(
      px * 26 + valueNoise(px * 6, py * 6, 3) * 2,
      py * 3,
      7,
    );
    const fur = fbm(px * 60, py * 60, 2, 12);
    const stripe =
      clamp01((stripes - 0.45) * 4) * clamp01(1 - (py - bodyY + ry) * 6);
    const belly = clamp01((py - bodyY) / ry - 0.3);
    let colour: Rgb = [
      mix(GINGER[0], STRIPE[0], stripe * 0.8),
      mix(GINGER[1], STRIPE[1], stripe * 0.8),
      mix(GINGER[2], STRIPE[2], stripe * 0.8),
    ];
    colour = [
      mix(colour[0], CREAM[0], belly),
      mix(colour[1], CREAM[1], belly),
      mix(colour[2], CREAM[2], belly),
    ];
    out = over(
      out,
      0.42 + 0.4 * lit + 0.12 * fur - 0.08 * stripe,
      colour,
      cover,
    );
  }

  // Front paws: tucked under the chin, then reaching forward in the stretch.
  const headX = bodyX - 0.26 - 0.12 * s;
  const headY = bodyY + 0.03 + 0.03 * s;
  for (const side of [0, 1]) {
    const pawLen = 0.05 + 0.1 * s;
    const pawX = headX + 0.03 - pawLen * 0.2 - 0.02 * side;
    const pawY = headY + 0.08 + 0.014 * side;
    const paw = ellipseCover(px - pawX, py - pawY, pawLen + 0.03, 0.028, 0.4);
    if (paw > 0) out = over(out, 0.7 - 0.08 * side, CREAM, paw);
  }

  // Head: round, with two ears and shut eyes.
  const hr = 0.122;
  const head = ellipseCover(px - headX, py - headY, hr * 1.1, hr, 0.18);
  out = over(
    out,
    0.1,
    [34, 20, 18],
    ellipseCover(px - headX, py - headY, hr * 1.18, hr * 1.1, 0.1) * 0.85,
  );
  const ears: readonly (readonly [number, number])[] = [
    [-0.058, earNear],
    [0.058, earFar],
  ];
  for (const [ox, flick] of ears) {
    const ex = headX + ox + (ox > 0 ? -0.012 : 0.012) * flick;
    const ey = headY - 0.125 + 0.02 * flick;
    const half = clamp01((py - (ey - 0.03)) / 0.11);
    const w = 0.055 * half;
    const c =
      clamp01((w - Math.abs(px - ex + 0.01 * flick * (1 - half))) / 0.01) *
      (py > ey - 0.03 && py < headY - 0.05 ? 1 : 0);
    const edge =
      clamp01(
        (w + 0.012 - Math.abs(px - ex + 0.01 * flick * (1 - half))) / 0.01,
      ) * (py > ey - 0.042 && py < headY - 0.05 ? 1 : 0);
    if (edge > 0) out = over(out, 0.1, [34, 20, 18], edge * 0.9);
    if (c > 0) {
      const inner = clamp01((w * 0.5 - Math.abs(px - ex)) / 0.01) * half;
      out = over(out, 0.88, GINGER, c);
      out = over(out, 0.85, [250, 176, 176], inner * 0.9);
    }
  }
  if (head > 0) {
    const lit = shade(px - headX, py - headY, hr * 1.1, hr);
    const fur = fbm(px * 60, py * 60, 2, 13);
    const cheeks = clamp01(((py - headY) / hr - 0.1) * 1.5);
    const base: Rgb = [
      mix(GINGER[0], CREAM[0], cheeks),
      mix(GINGER[1], CREAM[1], cheeks),
      mix(GINGER[2], CREAM[2], cheeks),
    ];
    const forehead = clamp01(1 - (py - headY + hr) / (hr * 0.8));
    const bars = clamp01((valueNoise((px - headX) * 70, 3, 5) - 0.4) * 4);
    const stripeHead =
      forehead * bars * clamp01(1 - Math.abs(px - headX) / 0.09);
    const face: Rgb = [
      mix(base[0], STRIPE[0], stripeHead * 0.7),
      mix(base[1], STRIPE[1], stripeHead * 0.7),
      mix(base[2], STRIPE[2], stripeHead * 0.7),
    ];
    out = over(
      out,
      0.66 + 0.3 * lit + 0.1 * fur - 0.1 * stripeHead,
      face,
      head,
    );
    // Whiskers: faint pale lines fanning out from the muzzle.
    for (const side of [-1, 1]) {
      for (const k of [-1, 0, 1]) {
        const wx = (px - headX) * side - 0.03;
        const wy = py - (headY + 0.04 + k * 0.014 + wx * k * 0.25);
        if (wx > 0 && wx < 0.1 && Math.abs(wy) < 0.0035)
          out = over(out, 0.9, [255, 240, 220], 0.55 * (1 - wx / 0.1));
      }
    }
    // Shut eyes: two small downward curves, and a pink nose.
    for (const ox of [-0.052, 0.052]) {
      const ex = px - (headX + ox);
      const ey = py - (headY + 0.004 + 0.004 * ex * ex * 200);
      if (Math.abs(ex) < 0.026 && Math.abs(ey) < 0.009)
        out = over(out, 0.3, [70, 44, 40], 1);
    }
    if (Math.hypot(px - headX, py - (headY + 0.04)) < 0.017)
      out = over(out, 0.6, [240, 150, 150], 1);
  }
  // A warm rim of lamp light along the top of the back.
  const rim =
    cover * clamp01(1 - Math.abs(py - (bodyY - ry * 0.85)) / 0.025) * 0.18;
  out = tint(out, rim, [255, 226, 170], 0.18);
  return out;
}

/** Dust motes drifting up through the lamplight, each on its own slow loop. */
function motes(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  for (let i = 0; i < 14; i++) {
    const phase = (u * (1 + (i % 3)) + hash2(i, 1, 9)) % 1;
    const mx =
      LAMP.x +
      0.18 +
      (hash2(i, 2, 9) - 0.5) * 0.6 +
      0.03 * Math.sin(TAU * (phase + i));
    const my = 0.75 - phase * 0.6;
    const d = Math.hypot(px - mx, py - my);
    if (d > 0.02) continue;
    const fade = Math.sin(phase * Math.PI);
    out = tint(
      out,
      clamp01((0.02 - d) / 0.012) * fade * 0.9,
      [255, 232, 180],
      0.35,
    );
  }
  return out;
}

/** A cat asleep on an unfolded letter on a wooden desk, in the glow of a lamp. */
export const catField: Field = (x, y, t, aspect) => {
  prepare(t, aspect);
  const px = ((x - 0.5) * aspect) / scale;
  const py = (y - 0.5) / scale + 0.5;
  let sample = desk(px, py);
  sample = letter(sample, px, py);
  sample = cat(sample, px, py);
  sample = motes(sample, px, py);
  const vignette = clamp01(1.15 - Math.hypot(x - 0.5, (y - 0.5) * 0.9) * 1.1);
  return {
    brightness: clamp01(sample.brightness * (0.55 + 0.45 * vignette)),
    r: sample.r * (0.6 + 0.4 * vignette),
    g: sample.g * (0.6 + 0.4 * vignette),
    b: sample.b * (0.6 + 0.4 * vignette),
  };
};
