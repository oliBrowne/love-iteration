import type { Field, FieldSample } from '../../ascii/field';
import { clamp01, fbm, hash2, mix, valueNoise } from '../../ascii/helpers';
import {
  PERIOD,
  flashAt,
  fogAt,
  heartAt,
  heartShape,
  rainAt,
  type Rgb,
} from './rain';

const TAU = Math.PI * 2;
const HORIZON = 0.66;
const SILL = 0.82;
const PALETTE: readonly Rgb[] = [
  [255, 196, 110],
  [255, 150, 140],
  [170, 210, 255],
  [255, 230, 170],
  [140, 230, 200],
];
const FOG_COLOUR: Rgb = [186, 197, 224];
const LIGHTNING: Rgb = [205, 218, 255];
const COLUMN_SPREAD = 14;

// Time-only values are the same for every cell, so work them out once per frame.
let frameKey = Number.NaN;
let frameAspect = Number.NaN;
let u = 0;
let rain = 0;
let fog = 0;
let flash = 0;
let heart = 0;
let columns = 12;
let frameWidth = 1;
function prepare(t: number, aspect: number): void {
  if (t === frameKey && aspect === frameAspect) return;
  frameKey = t;
  frameAspect = aspect;
  frameWidth = aspect;
  u = (((t % PERIOD) + PERIOD) % PERIOD) / PERIOD;
  rain = rainAt(t);
  fog = fogAt(t);
  flash = flashAt(t);
  heart = heartAt(t);
  columns = Math.max(8, Math.min(24, Math.round(aspect * COLUMN_SPREAD)));
}

function lerpRgb(a: Rgb, b: Rgb, k: number): Rgb {
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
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

function add(base: FieldSample, amount: number, colour: Rgb): FieldSample {
  const k = clamp01(amount);
  return {
    brightness: Math.min(1, base.brightness + amount * 0.7),
    r: mix(base.r, colour[0], k),
    g: mix(base.g, colour[1], k),
    b: mix(base.b, colour[2], k),
  };
}

const CELL = 0.1;

/** Out-of-focus lights: soft discs with a brighter rim, as a camera sees a city through wet glass. */
function bokeh(
  base: FieldSample,
  px: number,
  py: number,
  reflected: boolean,
): FieldSample {
  let out = base;
  const first = Math.floor(px / CELL);
  for (let cx = first - 1; cx <= first + 1; cx++) {
    for (let j = 0; j < 2; j++) {
      if (hash2(cx, j, 4) > 0.82) continue;
      const bx = (cx + 0.15 + 0.7 * hash2(cx, j, 1)) * CELL;
      const by = 0.34 + 0.28 * hash2(cx, j, 2);
      const radius = 0.028 + 0.034 * hash2(cx, j, 3);
      const dx = px - bx;
      let dy = py - by;
      let strength = 0.8;
      if (reflected) {
        // The same lights, smeared down the wet road.
        dy = (py - (HORIZON + 0.03 + (by - 0.34) * 0.8)) / 3;
        strength = 0.5;
      }
      const d = Math.hypot(dx, dy);
      if (d > radius * 1.2) continue;
      const twinkle =
        0.82 + 0.18 * Math.sin(TAU * ((1 + (cx & 1)) * u + hash2(cx, j, 5)));
      const disc = clamp01((radius - d) / (radius * 0.4));
      const rim = reflected
        ? 0
        : 0.35 * Math.exp(-(((d - radius * 0.9) / (radius * 0.18)) ** 2));
      const palette = PALETTE[Math.floor(hash2(cx, j, 6) * PALETTE.length)];
      if (!palette) continue;
      out = add(out, (disc * 0.85 + rim) * strength * twinkle, palette);
    }
  }
  return out;
}

/** The blurred street beyond the glass: a dusk sky, a skyline, a lamp, a wet road, bokeh lights. */
function street(px: number, py: number): FieldSample {
  let sample: FieldSample;
  if (py >= HORIZON) {
    const sheen = fbm(px * 2.2, py * 16, 3, 11);
    const c = lerpRgb([30, 34, 58], [58, 54, 84], clamp01((py - HORIZON) * 6));
    sample = {
      brightness: 0.14 + 0.14 * sheen + 0.12 * flash,
      r: c[0],
      g: c[1],
      b: c[2],
    };
  } else {
    const g = clamp01(py / HORIZON);
    const sky = lerpRgb([44, 56, 92], [104, 90, 118], g ** 1.6);
    sample = {
      brightness: 0.22 + 0.2 * g + 0.06 * fbm(px * 2, py * 5, 3, 3),
      r: sky[0],
      g: sky[1],
      b: sky[2],
    };
    // Rooftops: broad blocks of different heights that sit darker than the sky.
    const block = Math.floor((px + 0.03) / 0.17);
    const top = 0.3 + 0.2 * hash2(block, 3, 1);
    if (py > top) {
      sample = {
        brightness: 0.1 + 0.08 * (py - top) + 0.06 * flash,
        r: 24,
        g: 28,
        b: 50,
      };
    }
    sample = over(
      sample,
      sample.brightness + 0.5 * flash,
      LIGHTNING,
      flash * 0.7,
    );
  }
  sample = bokeh(sample, px, py, false);
  if (py >= HORIZON) sample = bokeh(sample, px, py, true);
  return sample;
}

/** A drop of water on the glass: it shows a small upside-down, magnified copy of the street. */
function lens(
  base: FieldSample,
  px: number,
  py: number,
  cx: number,
  cy: number,
  radius: number,
): FieldSample {
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx / radius;
  const ly = dy / radius;
  const d = Math.hypot(lx, ly);
  if (d >= 1.12) return base;
  const inside = street(cx - dx * 3.2, cy - dy * 3.2);
  const lift = 0.18;
  const edge = clamp01((1 - d) / 0.25);
  let sample = over(
    base,
    inside.brightness * 1.3 + lift,
    [inside.r, inside.g, inside.b],
    edge,
  );
  // A dark rim, then a bright glint on the upper left where the glass catches the light.
  sample = over(
    sample,
    0.04,
    [20, 24, 46],
    (1 - edge) * 0.8 * (d < 1 ? 1 : 0.4),
  );
  const glint = Math.exp(-(((lx + 0.42) ** 2 + (ly + 0.46) ** 2) / 0.06));
  return add(sample, glint * 0.85, [255, 255, 255]);
}

/** One grid of resting drops. Larger drops keep a small one just below, about to join them. */
function beadLayer(
  base: FieldSample,
  px: number,
  py: number,
  size: number,
  skip: number,
  radiusMin: number,
  radiusVar: number,
  seed: number,
): FieldSample {
  const ix = Math.floor(px / size);
  const iy = Math.floor(py / size);
  if (hash2(ix, iy, seed) > skip) return base;
  const cx = (ix + 0.28 + 0.44 * hash2(ix, iy, seed + 1)) * size;
  const cy = (iy + 0.28 + 0.44 * hash2(ix, iy, seed + 2)) * size;
  const grow = 0.6 + 0.4 * rain;
  const radius = (radiusMin + radiusVar * hash2(ix, iy, seed + 3)) * grow;
  let out = lens(base, px, py, cx, cy, radius);
  if (radius > 0.026 && hash2(ix, iy, seed + 4) > 0.4) {
    const small = radius * 0.55;
    out = lens(out, px, py, cx + radius * 0.25, cy + radius * 1.5, small);
  }
  return out;
}

function beads(base: FieldSample, px: number, py: number): FieldSample {
  // Many small drops everywhere, then fewer large ones, so the whole pane feels wet.
  const small = beadLayer(base, px, py, 0.06, 0.5, 0.014, 0.014, 6);
  return beadLayer(small, px, py, 0.13, 0.55, 0.03, 0.014, 61);
}

/** Drops that run down the glass at their own pace, each leaving a wet line behind it. */
function runners(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  for (let i = 0; i < columns; i++) {
    const threshold = 0.7 * hash2(i, 1, 21);
    const alpha = clamp01((rain - threshold) * 4);
    if (alpha <= 0) continue;
    const x0 = ((i + 0.2 + 0.6 * hash2(i, 2, 21)) / columns) * frameWidth;
    if (Math.abs(px - x0) > 0.05) continue;
    const cycles = 3 + Math.floor(hash2(i, 3, 21) * 6);
    const length = 0.34 + 0.3 * hash2(i, 4, 21);
    const p = (hash2(i, 5, 21) + cycles * u) % 1;
    const headY =
      -0.1 + (1.1 + length) * p + 0.012 * Math.sin(TAU * (p * 4 + i));
    const sway = 0.006 * Math.sin(py * 38 + i * 3.1);
    const dx = px - x0 - sway;
    const dy = py - headY;
    if (dy < 0 && dy > -length) {
      const along = -dy / length;
      const width = 0.012 + 0.008 * (1 - along);
      const line = clamp01(1 - Math.abs(dx) / width) * (1 - along) * alpha;
      if (line > 0) out = add(out, line * 0.9, [190, 212, 245]);
    }
    const radius = 0.028 + 0.012 * hash2(i, 6, 21);
    if (Math.hypot(dx, dy) < radius * 1.15 && alpha > 0.25) {
      out = lens(out, px, py, x0 + sway, headY, radius);
    }
  }
  return out;
}

/** Thin streaks of rain falling outside, faint and fast, thicker as the rain does. */
function falling(base: FieldSample, px: number, py: number): FieldSample {
  const lanes = 34;
  const lane = Math.floor(px * lanes);
  const h = hash2(lane, 1, 31);
  if (h > rain * 0.9) return base;
  const cycles = 40 + Math.floor(h * 20);
  const head = (hash2(lane, 2, 31) + cycles * u) % 1;
  const behind = (head - py + 1) % 1;
  if (behind > 0.07) return base;
  const across = Math.abs(px * lanes - lane - 0.5);
  if (across > 0.35) return base;
  return add(base, (1 - behind / 0.07) * 0.22, [170, 195, 240]);
}

/** Fresh drops landing on the glass: a quick bright splash that spreads into a ring. */
function taps(base: FieldSample, px: number, py: number): FieldSample {
  if (rain < 0.2) return base;
  let out = base;
  for (let i = 0; i < 9; i++) {
    const cycles = 6 + Math.floor(hash2(i, 1, 51) * 5);
    const age = ((hash2(i, 2, 51) + cycles * u) % 1) * 4;
    if (age > 1) continue;
    const cx = (0.08 + 0.84 * hash2(i, 3, 51)) * frameWidth;
    const cy = 0.12 + 0.55 * hash2(i, 4, 51);
    const d = Math.hypot(px - cx, py - cy);
    const ringR = 0.012 + 0.04 * age;
    const ring = Math.exp(-(((d - ringR) / 0.007) ** 2)) * (1 - age);
    if (ring > 0.02) out = add(out, ring * 0.7 * rain, [225, 236, 255]);
  }
  return out;
}

function condensation(base: FieldSample, px: number, py: number): FieldSample {
  if (fog <= 0.005) return base;
  const noise = fbm(px * 3.4, py * 3.4, 3, 8);
  let amount = fog * clamp01(0.5 + 0.7 * py + 0.9 * (noise - 0.5));
  const size = 0.2;
  const hx = (px - frameWidth * 0.5) / size;
  const hy = -(py - 0.38) / size + 0.3;
  const edge = heart > 0 ? heartShape(hx, hy) : 0;
  // The wiped heart: a patch of clear glass, revealed from its point upward.
  const reveal = clamp01((-1 + 2.7 * heart - hy) / 0.2);
  const wiped = edge * reveal;
  amount *= 1 - wiped;
  let out = over(base, 0.5 + 0.12 * noise, FOG_COLOUR, amount * 0.9);
  if (wiped <= 0) return out;
  // A soft rose glow inside the heart, as if the street lights shine through it.
  out = add(out, wiped * 0.55 * fog, [255, 150, 160]);
  // A thin bright ridge of water where the finger pushed the fog aside.
  const ridge = edge < 0.7 ? (0.7 - edge) * 1.8 * fog * reveal : 0;
  return add(out, ridge, [244, 246, 255]);
}

/** The inside of the window: a dark frame, a wooden sill, a warm mug with a curl of steam. */
function room(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const edge = Math.min(px, frameWidth - px, py);
  if (edge < 0.045) {
    out = over(out, 0.1, [36, 26, 28], clamp01((0.045 - edge) / 0.02));
  }
  if (py > SILL) {
    const grain = fbm(px * 4, py * 40, 3, 13);
    const lift = clamp01(1 - (py - SILL) / 0.02);
    out = over(out, 0.34 + 0.18 * grain + 0.3 * lift, [120, 80, 62], 1);
    // Warm light from the mug pools on the wood.
    const pool = Math.exp(-(((px - frameWidth * 0.78) / 0.26) ** 2));
    out = add(out, pool * 0.35, [255, 190, 120]);
  }
  const mx = frameWidth * 0.78;
  const top = 0.69;
  const mugDx = px - mx;
  if (Math.abs(mugDx) < 0.06 && py > top && py < SILL + 0.01) {
    const roundness = Math.sqrt(1 - (mugDx / 0.06) ** 2);
    const tea = py < top + 0.014;
    out = tea
      ? over(out, 0.4, [170, 100, 62], 1)
      : over(out, 0.5 + 0.35 * roundness, [255, 226, 196], 1);
  }
  const handle = Math.hypot(px - (mx + 0.066), py - 0.75);
  if (handle < 0.028 && handle > 0.014)
    out = over(out, 0.6, [255, 226, 196], 1);
  // Steam rises in a slow wave and thins out.
  const rise = (top - py) / 0.4;
  if (rise > 0 && rise < 1) {
    const sx = mx + 0.02 * Math.sin(TAU * (py * 2.6 + 4 * u)) * (0.4 + rise);
    const width = 0.022 + 0.045 * rise;
    const cloud = 0.6 + 0.4 * valueNoise(py * 9, 3 * u * 4, 41);
    const density =
      clamp01(1 - Math.abs(px - sx) / width) * (1 - rise) ** 1.3 * cloud;
    if (density > 0) out = add(out, density * 1.1, [248, 242, 250]);
  }
  return out;
}

export const rainField: Field = (x, y, t, aspect) => {
  prepare(t, aspect);
  const px = x * aspect;
  const py = y;
  let sample = street(px, py);
  sample = falling(sample, px, py);
  sample = condensation(sample, px, py);
  sample = taps(sample, px, py);
  sample = beads(sample, px, py);
  sample = runners(sample, px, py);
  sample = room(sample, px, py);
  const dx = x - 0.5;
  const dy = y - 0.5;
  const shade = 1 - 0.3 * (dx * dx + dy * dy) * 2;
  return {
    brightness: clamp01(sample.brightness * (0.85 + 0.15 * shade)),
    r: sample.r * shade,
    g: sample.g * shade,
    b: sample.b * shade,
  };
};
