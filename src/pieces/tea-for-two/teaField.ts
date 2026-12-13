import type { Field, FieldSample } from '../../ascii/field';
import { clamp01, fbm, hash2, mix, valueNoise } from '../../ascii/helpers';
import {
  PERIOD,
  ellipseCover,
  heartAt,
  heartShape,
  CUP_X,
  leanAt,
  strandX,
} from './tea';

type Rgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const TABLE_Y = 0.66;
const CUP_Y = 0.6;
const STEAM_TOP = 0.1;
const CUP_SCALE = 1.3;
const STEAM_BASE = CUP_Y - 0.06;
const MEET_Y = STEAM_BASE - 0.55 * (STEAM_BASE - STEAM_TOP) - 0.02;
const WINDOW = { x: 0, y: 0.26, hw: 0.34, hh: 0.22 };
const LAMP = { x: -0.36, y: 0.3 };
const CLOTH: Rgb = [196, 112, 122];
const CLOTH_PALE: Rgb = [236, 208, 196];
const CUPS: readonly { side: number; body: Rgb; trim: Rgb }[] = [
  { side: -1, body: [214, 116, 132], trim: [250, 224, 210] },
  { side: 1, body: [126, 160, 200], trim: [244, 232, 214] },
];

let frameKey = Number.NaN;
let frameAspect = Number.NaN;
let u = 0;
let lean = 0;
let heart = 0;
let scale = 1;
function prepare(t: number, aspect: number): void {
  if (t === frameKey && aspect === frameAspect) return;
  frameKey = t;
  frameAspect = aspect;
  u = (((t % PERIOD) + PERIOD) % PERIOD) / PERIOD;
  lean = leanAt(t);
  heart = heartAt(t);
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

function glow(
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

/** The wall: warm plaster lit by a lamp at the left, with a dusk window and falling snow. */
function room(px: number, py: number): FieldSample {
  const grain = fbm(px * 6, py * 6, 3, 3);
  const lamp = Math.exp(-(((px - LAMP.x) ** 2 + (py - LAMP.y) ** 2) / 0.12));
  let out: FieldSample = {
    brightness: 0.2 + 0.1 * grain + 0.24 * lamp,
    r: 84 + 80 * lamp + 14 * grain,
    g: 54 + 46 * lamp + 8 * grain,
    b: 62 + 30 * lamp,
  };
  const wx = px - WINDOW.x;
  const wy = py - WINDOW.y;
  const box =
    clamp01((WINDOW.hw - Math.abs(wx)) / 0.012) *
    clamp01((WINDOW.hh - Math.abs(wy)) / 0.012);
  if (box > 0) {
    // Dusk sky: deeper blue at the top, a rose line at the horizon, a few far lights.
    const v = clamp01((wy + WINDOW.hh) / (2 * WINDOW.hh));
    const dusk = 0.5 + 0.5 * Math.sin(u * TAU - 1.2);
    let sky: FieldSample = {
      brightness: 0.3 + 0.18 * v + 0.06 * dusk * v,
      r: mix(40, 170, v * v) + 20 * dusk * v,
      g: mix(60, 100, v * v),
      b: mix(130, 150, v),
    };
    if (v > 0.8) {
      const lit = hash2(Math.floor(px * 60), 4, 8) > 0.72 ? 1 : 0;
      const twinkle = 0.6 + 0.4 * Math.sin(u * TAU * 3 + px * 40);
      sky = glow(sky, lit * twinkle * 0.8, [255, 214, 140], 0.3);
    }
    // Snow, each flake on its own slow fall.
    for (let i = 0; i < 26; i++) {
      const phase = (u * (1 + (i % 3)) + hash2(i, 1, 3)) % 1;
      const fx =
        WINDOW.x +
        (hash2(i, 2, 3) - 0.5) * 2 * WINDOW.hw * 0.95 +
        0.012 * Math.sin(TAU * (phase * 2 + i));
      const fy = WINDOW.y - WINDOW.hh + phase * 2 * WINDOW.hh;
      const d = Math.hypot(px - fx, py - fy);
      if (d < 0.012)
        sky = glow(sky, clamp01((0.012 - d) / 0.006), [230, 236, 255], 0.35);
    }
    // A shooting star slips across the dusk as the steam parts.
    const sp = clamp01(((frameKey % PERIOD) - 24) / 2.4);
    if (sp > 0 && sp < 1) {
      const hx = WINDOW.x + WINDOW.hw * (0.8 - 1.5 * sp);
      const hy = WINDOW.y - WINDOW.hh * (0.8 - 1.1 * sp);
      const ax = -1.5 * WINDOW.hw;
      const ay = 1.1 * WINDOW.hh;
      const len = Math.hypot(ax, ay);
      const along = ((px - hx) * -ax + (py - hy) * -ay) / len;
      const across = Math.abs(((px - hx) * ay - (py - hy) * ax) / len);
      if (along > 0 && along < 0.24) {
        const tail = (1 - along / 0.24) * Math.sin(sp * Math.PI);
        sky = glow(
          sky,
          tail * clamp01(1 - across / 0.012) * 1.3,
          [255, 248, 224],
          0.95,
        );
      }
    }
    // Frame: a thin cross and a pale sill.
    const bar = Math.min(Math.abs(wx), Math.abs(wy));
    const frame = clamp01(1 - bar / 0.01);
    sky = over(sky, 0.34, [150, 112, 98], frame * 0.9);
    out = over(out, sky.brightness, [sky.r, sky.g, sky.b], box);
  }
  const rim = clamp01(
    1 -
      Math.abs(
        Math.max(Math.abs(wx) - WINDOW.hw, Math.abs(wy) - WINDOW.hh) - 0.008,
      ) /
        0.012,
  );
  out = over(out, 0.45, [176, 130, 112], rim * 0.9);
  return out;
}

/** A checked cloth on the table, brighter near the lamp, with a soft fold. */
function table(base: FieldSample, px: number, py: number): FieldSample {
  if (py < TABLE_Y) return base;
  const depth = (py - TABLE_Y) / (1 - TABLE_Y);
  // The check gets bigger toward the viewer, like perspective.
  const size = 0.05 + 0.07 * depth;
  const cx = Math.floor(px / size);
  const cy = Math.floor((py - TABLE_Y) / (size * 0.5));
  const check = (cx + cy) % 2 === 0 ? 1 : 0;
  const lamp = Math.exp(-(((px - LAMP.x) ** 2 + (py - 0.7) ** 2) / 0.3));
  const fold = fbm(px * 4, py * 14, 3, 6);
  const colour: Rgb = check ? CLOTH : CLOTH_PALE;
  const lit = 0.34 + 0.2 * lamp + 0.1 * fold - 0.1 * depth;
  const edge = clamp01((py - TABLE_Y) / 0.006);
  const v = 0.82 + 0.3 * lamp + 0.1 * fold;
  return over(
    base,
    lit * (check ? 0.85 : 1.15),
    [colour[0] * v * 0.78, colour[1] * v * 0.78, colour[2] * v * 0.78],
    edge,
  );
}

/** One cup on its saucer: rounded body, handle, dark tea with a glint, a rim of lamp light. */
function cup(
  base: FieldSample,
  worldX: number,
  worldY: number,
  def: (typeof CUPS)[number],
): FieldSample {
  let out = base;
  const cx = def.side * CUP_X;
  // Draw the cup larger: shrink the sample point toward the saucer's base.
  const anchorY = CUP_Y + 0.08;
  const px = cx + (worldX - cx) / CUP_SCALE;
  const py = anchorY + (worldY - anchorY) / CUP_SCALE;
  // A soft shadow and the saucer.
  out = glow(
    out,
    ellipseCover(px - cx - 0.02, py - (CUP_Y + 0.082), 0.17, 0.034, 0.5) * 0.5,
    [34, 20, 28],
    -0.15,
  );
  const saucer = ellipseCover(px - cx, py - (CUP_Y + 0.07), 0.15, 0.036, 0.3);
  if (saucer > 0) {
    const sh = clamp01(
      0.7 - 0.35 * ((px - cx) / 0.15) * (def.side > 0 ? -1 : 1),
    );
    out = over(out, 0.55 + 0.35 * sh, def.trim, saucer);
    const inner = ellipseCover(px - cx, py - (CUP_Y + 0.072), 0.1, 0.022, 0.4);
    out = over(out, 0.4, [200, 170, 160], inner * 0.5);
  }
  // Handle on the outer side: a small ring.
  const hx = cx + def.side * 0.105;
  const hy = CUP_Y + 0.025;
  const ring = Math.abs(Math.hypot((px - hx) / 0.04, (py - hy) / 0.034) - 1);
  if (ring < 0.3 && (px - cx) * def.side > 0.085) {
    out = over(out, 0.62, def.body, clamp01((0.3 - ring) / 0.12));
  }
  // The body: wide at the rim, rounded at the base.
  const v = (py - (CUP_Y - 0.02)) / 0.1;
  if (v > 0 && v < 1.05) {
    const half = 0.1 - 0.035 * (1 - Math.sqrt(Math.max(0, 1 - v * v * 0.98)));
    const dx = (px - cx) / half;
    const body =
      clamp01((1 - Math.abs(dx)) / 0.06) * clamp01((1.03 - v) / 0.05);
    if (body > 0) {
      const round = Math.sqrt(Math.max(0, 1 - dx * dx));
      const lit = clamp01(
        0.4 + 0.5 * round - 0.35 * dx * (def.side > 0 ? -1 : 1) * 0.5,
      );
      const band = clamp01(1 - Math.abs(v - 0.28) / 0.035);
      const dots =
        hash2(Math.floor(px * 90), Math.floor(py * 90), 5) > 0.88 &&
        v > 0.4 &&
        v < 0.85
          ? 0.5
          : 0;
      const fine = fbm(px * 80, py * 80, 2, 2);
      let colour: Rgb = def.body;
      colour = [
        mix(colour[0], def.trim[0], Math.max(band, dots) * 0.85),
        mix(colour[1], def.trim[1], Math.max(band, dots) * 0.85),
        mix(colour[2], def.trim[2], Math.max(band, dots) * 0.85),
      ];
      out = over(
        out,
        0.28 + 0.52 * lit + 0.05 * fine,
        [
          colour[0] * (0.55 + 0.5 * lit),
          colour[1] * (0.55 + 0.5 * lit),
          colour[2] * (0.55 + 0.5 * lit),
        ],
        body,
      );
    }
  }
  // The top: a rim ellipse, the tea inside, its glint and a slow ripple.
  const lip = ellipseCover(px - cx, py - (CUP_Y - 0.02), 0.1, 0.024, 0.2);
  if (lip > 0) {
    out = over(out, 0.8, def.trim, lip);
    const tea = ellipseCover(px - cx, py - (CUP_Y - 0.018), 0.086, 0.018, 0.3);
    const ripple =
      0.5 +
      0.5 *
        Math.sin(
          Math.hypot((px - cx) * 3, (py - CUP_Y) * 9) * 28 - u * TAU * 6,
        );
    out = over(out, 0.24 + 0.1 * ripple, [136 + 20 * ripple, 78, 40], tea);
    const glint = clamp01(
      1 - Math.hypot((px - cx + 0.03) * 1.2, (py - CUP_Y + 0.02) * 4) / 0.03,
    );
    out = glow(out, glint * tea, [255, 236, 190], 0.5);
  }
  return out;
}

/** The small plate between the cups: two biscuits and a spoon. */
function treats(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const pc = { x: 0, y: 0.82 };
  const plate = ellipseCover(px - pc.x, py - pc.y, 0.17, 0.05, 0.25);
  if (plate > 0) {
    out = over(out, 0.62, [236, 226, 214], plate);
    const well = ellipseCover(px - pc.x, py - pc.y, 0.12, 0.034, 0.4);
    out = over(out, 0.46, [200, 184, 174], well * 0.6);
  }
  for (const [ox, oy] of [
    [-0.045, -0.006],
    [0.05, -0.002],
  ] as const) {
    const bx = px - pc.x - ox;
    const by = py - pc.y - oy;
    const b = ellipseCover(bx, by, 0.052, 0.026, 0.3);
    if (b > 0) {
      const fleck = hash2(Math.floor(px * 120), Math.floor(py * 120), 8) > 0.9;
      out = over(
        out,
        fleck ? 0.34 : 0.62,
        fleck ? [110, 70, 44] : [226, 172, 98],
        b,
      );
      out = glow(
        out,
        clamp01(1 - (by + 0.012) / 0.012) * b * 0.4,
        [255, 224, 170],
        0.14,
      );
    }
  }
  return out;
}

/** Curls of steam: two twisting strands per cup that lean together and join. */
function steam(base: FieldSample, px: number, py: number): FieldSample {
  const h = (STEAM_BASE - py) / (STEAM_BASE - STEAM_TOP);
  if (h < 0 || h > 1) return base;
  const fade =
    clamp01(h / 0.08) * (1 - clamp01((h - 0.62) / 0.38)) * (0.85 + 0.15 * lean);
  let density = 0;
  for (const side of [-1, 1]) {
    for (const strand of [0, 1]) {
      const cx = strandX(side, strand, h, frameKey, lean);
      const w = (0.008 + 0.024 * h) * (1 - 0.4 * lean * h);
      const d = (px - cx) / w;
      density += Math.exp(-d * d) * (strand === 0 ? 1 : 0.75);
    }
  }
  const drift = 0.5 + 0.5 * Math.sin(h * 14 - u * TAU * 10 + px * 20);
  const wisp = 0.5 * valueNoise(px * 26, py * 16, 4) + 0.5 * drift;
  const hole =
    1 - 0.9 * heart * clamp01(1 - Math.hypot(px, (py - MEET_Y) * 1.2) / 0.1);
  const amount =
    hole *
    Math.min(0.6 - 0.12 * lean, clamp01(density * fade * (0.45 + 0.8 * wisp)));
  if (amount <= 0) return base;
  // Where the two columns overlap, the light turns warm and bright.
  const together = clamp01((density - 1.1) * 0.7) * lean;
  return glow(
    glow(base, amount * 0.9, [236, 232, 236], 0.5 - 0.1 * lean),
    together * fade * 0.7,
    [255, 196, 190],
    0.2,
  );
}

/** A small heart of light where the curls meet, with sparkles drifting off it. */
function meeting(base: FieldSample, px: number, py: number): FieldSample {
  if (heart <= 0.001) return base;
  let out = base;
  const cy = MEET_Y;
  const size = 0.082 * (0.7 + 0.3 * heart) * (1 + 0.04 * Math.sin(u * TAU * 8));
  const f = heartShape(px / size, -(py - cy) / size + 0.1);
  const inside = clamp01(-f * 2.4);
  const edge = Math.exp(-((f / 0.06) ** 2));
  out = glow(
    out,
    Math.max(inside * 0.28, edge * 1.1) * heart,
    edge > inside * 0.5 ? [255, 214, 220] : [255, 168, 186],
    0.55,
  );
  // A thin ring of light around the heart that swells outward as it glows.
  const ringR = 0.15 + 0.02 * heart + 0.006 * Math.sin(u * TAU * 4);
  const ringD = Math.abs(Math.hypot(px, (py - cy) * 1.1) - ringR);
  out = glow(
    out,
    clamp01(1 - ringD / 0.005) * heart * heart * 0.7,
    [255, 206, 212],
    0.4,
  );
  // A wide soft halo.
  const halo = Math.exp(-((px ** 2 + (py - cy) ** 2) / 0.02));
  out = glow(out, halo * heart * 0.5, [255, 190, 190], 0.18);
  // Sparkles that rise from the heart and fade.
  for (let i = 0; i < 10; i++) {
    const phase = (u * 4 + hash2(i, 3, 4)) % 1;
    const sx =
      (hash2(i, 5, 4) - 0.5) * 0.16 + 0.02 * Math.sin(TAU * (phase + i));
    const sy = cy - 0.02 - phase * 0.12;
    const d = Math.hypot(px - sx, py - sy);
    if (d < 0.014)
      out = glow(
        out,
        clamp01((0.014 - d) / 0.008) * Math.sin(phase * Math.PI) * heart,
        [255, 240, 210],
        0.4,
      );
  }
  return out;
}

/** Two cups of tea on a checked cloth, and the steam from each leaning together. */
export const teaField: Field = (x, y, t, aspect) => {
  prepare(t, aspect);
  const px = ((x - 0.5) * aspect) / scale;
  const py = (y - 0.5) / scale + 0.5;
  let sample = room(px, py);
  sample = table(sample, px, py);
  sample = treats(sample, px, py);
  for (const def of CUPS) sample = cup(sample, px, py, def);
  sample = steam(sample, px, py);
  sample = meeting(sample, px, py);
  const vignette = clamp01(1.15 - Math.hypot(x - 0.5, (y - 0.5) * 0.9) * 1.1);
  return {
    brightness: clamp01(sample.brightness * (0.55 + 0.45 * vignette)),
    r: sample.r * (0.6 + 0.4 * vignette),
    g: sample.g * (0.6 + 0.4 * vignette),
    b: sample.b * (0.6 + 0.4 * vignette),
  };
};
