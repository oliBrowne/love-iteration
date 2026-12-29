import type { Field, FieldSample } from '../../ascii/field';
import { clamp01, fbm, hash2, mix, valueNoise } from '../../ascii/helpers';
import {
  CARS,
  CAR_GAP,
  CAR_LEN,
  DECK_Y,
  LOCO_LEN,
  PERIOD,
  PUFFS,
  RAIL_Y,
  SPAN,
  TRAIN_LENGTH,
  ZOOM,
  WATER_Y,
  cloudCover,
  ellipseCover,
  headX,
  moonLight,
  puffAt,
  running,
  whistlePuff,
  WHISTLE_PUFFS,
  shootingStar,
  windowState,
  wrap,
  type Puff,
} from './nightTrain';

type Rgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const WARM: Rgb = [255, 218, 150];
const ROSE: Rgb = [255, 160, 180];
const MOON_AT = { x: 0.28, y: 0.17 };
const CAR_COLOURS: readonly Rgb[] = [
  [182, 66, 104],
  [58, 118, 156],
];
const WINDOW_CENTRES = [0.2, 0.5, 0.8] as const;
const WINDOW_HALF = 0.11;

let frameKey = Number.NaN;
let frameAspect = Number.NaN;
let u = 0;
let head = 0;
let clouds = 0;
let ml = 1;
let go = 0;
let scale = 1;
let puffs: Puff[] = [];
let star = { x: 0, y: 0, fade: 0 };

function prepare(t: number, aspect: number): void {
  if (t === frameKey && aspect === frameAspect) return;
  frameKey = t;
  frameAspect = aspect;
  u = wrap(t) / PERIOD;
  head = headX(t);
  clouds = cloudCover(t);
  ml = moonLight(t);
  go = running(t);
  star = shootingStar(t);
  // Narrow screens zoom in a little so the train's windows stay readable.
  scale = Math.max(0.7, Math.min(1, aspect / 0.85));
  puffs = [];
  if (go > 0.001) {
    for (let i = 0; i < PUFFS; i++) puffs.push(puffAt(i, t));
    for (let i = 0; i < WHISTLE_PUFFS; i++) puffs.push(whistlePuff(i, t));
  }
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

function scaled(c: Rgb, k: number): Rgb {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** Which part of the train a position falls in, and how far along it (0–1). */
interface Slot {
  part: 'loco' | 'car' | 'gap' | 'none';
  car: number;
  along: number;
  s: number;
}

function slotAt(px: number): Slot {
  const s = (head - px) / ZOOM;
  if (s < -0.003 || s > TRAIN_LENGTH)
    return { part: 'none', car: 0, along: 0, s };
  if (s <= LOCO_LEN) return { part: 'loco', car: 0, along: s / LOCO_LEN, s };
  const o = s - LOCO_LEN;
  const car = Math.floor(o / (CAR_LEN + CAR_GAP));
  const local = o - car * (CAR_LEN + CAR_GAP);
  if (car >= CARS) return { part: 'none', car, along: 0, s };
  if (local > CAR_LEN) return { part: 'gap', car, along: 0, s };
  return { part: 'car', car, along: local / CAR_LEN, s };
}

/** Horizontal offset in a window pane for a position across it. */
function wx0(across: number): number {
  return across * 0.016;
}

/** Which window a carriage position is in (or -1) and how far across it, -1 to 1. */
function windowAt(along: number): { win: number; across: number } {
  for (let w = 0; w < WINDOW_CENTRES.length; w++) {
    const d = (along - (WINDOW_CENTRES[w] ?? 0)) / WINDOW_HALF;
    if (Math.abs(d) <= 1) return { win: w, across: d };
  }
  return { win: -1, across: 0 };
}

/** How much window light shines straight down at a column; used for the river's reflections. */
function windowLight(px: number): { lit: number; rose: boolean } {
  const slot = slotAt(px);
  if (slot.part !== 'car') return { lit: 0, rose: false };
  const { win, across } = windowAt(slot.along);
  if (win < 0) return { lit: 0, rose: false };
  const state = windowState(slot.car, win);
  return {
    lit: state.lit * (1 - 0.3 * across * across) * go,
    rose: state.rose,
  };
}

function ridge(px: number, far: boolean): number {
  return far
    ? 0.4 + 0.1 * fbm(px * 2.2 + 3, 0.3, 3, 21)
    : 0.52 + 0.07 * fbm(px * 3.1 + 8, 0.7, 3, 22);
}

/** Night sky: deep blue fading to a pale teal haze, with stars, a bright moon, clouds and a shooting star. */
function sky(px: number, py: number): FieldSample {
  const h = clamp01((0.62 - py) / 0.62);
  const haze = (1 - h) ** 2.4;
  let out: FieldSample = {
    brightness: 0.42 + 0.3 * haze + 0.08 * fbm(px * 3, py * 5, 3, 5),
    r: mix(44, 22, h) + 44 * haze,
    g: mix(84, 38, h) + 66 * haze,
    b: mix(150, 84, h) + 50 * haze,
  };
  // Stars, thinned out by the cloud.
  const cell = hash2(Math.floor(px * 100), Math.floor(py * 100), 2);
  if (cell > 0.985 && py < 0.46) {
    const twinkle = 0.55 + 0.45 * Math.sin(u * TAU * 4 + cell * 90);
    out = glow(
      out,
      twinkle * (1 - 0.7 * clouds) * (0.4 + 0.6 * h),
      [232, 238, 255],
      0.55,
    );
  }
  // The moon: a bright disc with a few darker seas, and a wide halo.
  const mx = px - MOON_AT.x;
  const my = py - MOON_AT.y;
  const disc = ellipseCover(mx, my, 0.052, 0.052, 0.18);
  const sea = fbm(mx * 40 + 4, my * 40, 3, 9);
  const moonSee = 1 - 0.92 * clouds;
  out = glow(
    out,
    Math.exp(-(mx * mx + my * my) / 0.012) * (0.9 - 0.4 * clouds),
    [150, 176, 226],
    0.3,
  );
  out = over(
    out,
    0.88 - 0.2 * sea,
    [244 - 24 * sea, 238 - 20 * sea, 214 - 10 * sea],
    disc * moonSee,
  );
  out = glow(
    out,
    Math.exp(-(mx * mx + my * my) / 0.0016) * moonSee,
    [236, 232, 214],
    0.2,
  );
  // Clouds drifting across, silver where the moon touches their edges.
  const drift = 0.16 * Math.sin(u * TAU);
  const n = fbm(px * 2.4 + drift, py * 8, 4, 41);
  const band = clamp01(1.1 - Math.abs(py - 0.2) / 0.36);
  const cloud = clamp01((n - (0.95 - clouds * 0.7)) * 4) * band;
  const lining = Math.exp(-(mx * mx + my * my) / 0.03) * (1 - clouds * 0.5);
  out = over(
    out,
    0.3 + 0.35 * lining,
    [34 + 150 * lining, 44 + 150 * lining, 76 + 130 * lining],
    cloud * 0.9,
  );
  // A shooting star.
  if (star.fade > 0.01) {
    const dx = 0.89;
    const dy = 0.45;
    const rx = px - star.x;
    const ry = py - star.y;
    const along = -(rx * dx + ry * dy);
    const perp = Math.abs(rx * dy - ry * dx);
    if (along > -0.01 && along < 0.16) {
      const trail =
        Math.exp(-((perp / 0.0035) ** 2)) * (1 - clamp01(along / 0.16));
      out = glow(out, trail * star.fade, [250, 246, 232], 0.7);
    }
  }
  return out;
}

/** Layered hills with pines, and low mist lying in the valley. */
function land(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const farTop = ridge(px, true);
  if (py > farTop) {
    const depth = clamp01((py - farTop) / 0.2);
    out = over(
      out,
      0.36 + 0.1 * ml - 0.06 * depth,
      [52 + 34 * ml, 82 + 38 * ml, 130 + 36 * ml],
      1,
    );
    out = glow(
      out,
      clamp01(1 - (py - farTop) / 0.008) * ml * 0.5,
      [130, 160, 210],
      0.2,
    );
  }
  const nearTop = ridge(px, false);
  // Pines stand along the nearer ridge.
  let top = nearTop;
  const tx = Math.floor(px / 0.045);
  if (hash2(tx, 5, 43) > 0.3) {
    const centre = (tx + 0.5 + (hash2(tx, 6, 43) - 0.5) * 0.3) * 0.045;
    const height = 0.04 + 0.055 * hash2(tx, 7, 43);
    const treeTop = nearTop - height;
    if (
      py > treeTop &&
      Math.abs(px - centre) < 0.015 * ((py - treeTop) / height)
    ) {
      top = Math.min(top, py - 0.001);
    }
  }
  if (py > top) {
    const shade = fbm(px * 25, py * 25, 3, 12);
    out = over(
      out,
      0.2 + 0.06 * ml + 0.04 * shade,
      [20 + 14 * ml + 8 * shade, 38 + 18 * ml + 8 * shade, 74 + 22 * ml],
      1,
    );
    out = glow(
      out,
      clamp01(1 - (py - top) / 0.006) * ml * 0.35,
      [120, 150, 200],
      0.15,
    );
  }
  // Mist in the valley, drifting very slowly.
  const mist = Math.exp(-(((py - 0.715) / 0.035) ** 2));
  const wisps =
    0.35 + 0.65 * fbm(px * 3 + 0.3 * Math.sin(u * TAU), py * 6, 3, 50);
  out = glow(
    out,
    mist * wisps * 0.55 * (0.4 + 0.6 * ml),
    [150, 176, 214],
    0.28,
  );
  return out;
}

/** The river: ripples, the moon's path, and the train's lit windows laid out on the water. */
function water(px: number, py: number): FieldSample {
  const d = py - WATER_Y;
  const near = clamp01(d / 0.2);
  const warp = 0.4 * fbm(px * 4, py * 10, 3, 9);
  const row = Math.sqrt(Math.max(d, 0)) * 50 - u * TAU * 4 + warp + px * 2;
  const crest = Math.pow(0.5 + 0.5 * Math.sin(row), 5);
  let out: FieldSample = {
    brightness: 0.3 + 0.06 * ml + 0.16 * crest * (0.4 + 0.6 * ml),
    r: mix(54, 30, near) + 40 * crest * ml,
    g: mix(98, 60, near) + 52 * crest * ml,
    b: mix(152, 100, near) + 56 * crest * ml,
  };
  // The moon's path, broken into glitter.
  const spread = 0.03 + 0.45 * d;
  const path = Math.exp(
    -(((px - MOON_AT.x - 0.02 * Math.sin(row * 0.5)) / spread) ** 2),
  );
  const sparkle =
    hash2(Math.floor(px * 80), Math.floor(d * 150 + u * 30), 6) > 0.55
      ? 1
      : 0.4;
  out = glow(
    out,
    path * (0.3 + 0.7 * crest) * sparkle * (1 - clouds) * 0.9,
    [236, 232, 214],
    0.5,
  );
  // The train's windows, stretched and rippled.
  const ripple = 0.012 * Math.sin(py * 70 - u * TAU * 5);
  const reflected = windowLight(px + ripple);
  if (reflected.lit > 0.05) {
    const fall = Math.exp(-d / 0.09) * (0.45 + 0.55 * crest);
    out = glow(
      out,
      reflected.lit * fall * 0.8,
      reflected.rose ? ROSE : WARM,
      0.45,
    );
  }
  return out;
}

/** The stone viaduct: coping, rails and sleepers, and arches with a pale ring of stones. */
function viaduct(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const pale = 0.5 + 0.5 * ml;
  // Warm light from the windows falls on the deck.
  const slot = slotAt(px);
  const spill = slot.part === 'car' || slot.part === 'loco' ? go * 0.5 : 0;
  if (py >= RAIL_Y && py < DECK_Y) {
    const sleepers = (((px / 0.03) % 1) + 1) % 1 < 0.3 && py < RAIL_Y + 0.011;
    out = over(
      out,
      0.3 + 0.14 * pale + (sleepers ? 0.06 : 0),
      scaled([130, 128, 156], 0.7 + 0.3 * pale),
      1,
    );
    out = glow(out, spill * Math.exp(-((py - RAIL_Y) / 0.025)), WARM, 0.3);
    // The rail catches the light.
    const rail = clamp01(1 - Math.abs(py - (RAIL_Y + 0.004)) / 0.0035);
    out = glow(out, rail * (0.3 + 0.2 * ml), [150, 168, 210], 0.22);
  }
  if (py >= DECK_Y && py < WATER_Y + 0.018) {
    const u2 = (((px % SPAN) + SPAN) % SPAN) - SPAN / 2;
    const archH = WATER_Y - DECK_Y - 0.014;
    const e = Math.hypot(u2 / 0.088, (py - WATER_Y) / archH);
    if (e > 1) {
      const course = (py - DECK_Y) / 0.016;
      const row = Math.floor(course);
      const mortar =
        course - row < 0.14 || (((px / 0.034 + row * 0.5) % 1) + 1) % 1 < 0.07;
      const grain = fbm(px * 60, py * 60, 3, 17);
      const k = (mortar ? 0.55 : 0.8 + 0.2 * grain) * (0.55 + 0.45 * pale);
      out = over(
        out,
        0.34 + 0.26 * k,
        [132 * k + 10, 134 * k + 12, 164 * k + 16],
        1,
      );
      // A lighter ring of voussoir stones round each arch.
      out = glow(
        out,
        clamp01(1 - (e - 1) / 0.12) * 0.5 * pale,
        [150, 154, 182],
        0.18,
      );
      out = glow(
        out,
        spill * 0.25 * Math.exp(-((py - DECK_Y) / 0.03)),
        WARM,
        0.15,
      );
    }
  }
  return out;
}

/** Draws a wheel and returns the sample, or the base if the point is outside it. */
function wheel(
  base: FieldSample,
  px: number,
  py: number,
  cx: number,
  cy: number,
  r: number,
): FieldSample {
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  if (d > r) return base;
  const rim = d > r * 0.75;
  const spoke = Math.abs(Math.sin(3 * Math.atan2(dy, dx) - head * 90)) > 0.85;
  return over(
    base,
    rim ? 0.5 : spoke ? 0.4 : 0.2,
    rim ? scaled([110, 120, 160], 0.6 + 0.4 * ml) : [22, 24, 38],
    1,
  );
}

function engine(
  base: FieldSample,
  px: number,
  py: number,
  s: number,
): FieldSample {
  let out = base;
  const lit = 0.8 + 0.2 * ml;
  const shade = 1 - 0.32 * clamp01((py - 0.52) / 0.1);
  const body: Rgb = scaled([150, 140, 196], shade * lit);
  // Boiler, rounded at the nose, with a rose band and a brass band.
  const noseCut = s < 0.014 ? (0.014 - s) / 0.014 : 0;
  if (s >= 0 && s <= 0.14 && py >= 0.56 + noseCut * 0.03 && py <= 0.624) {
    let c: Rgb = body;
    if (s > 0.06 && s < 0.072) c = scaled([196, 88, 112], shade);
    if (s > 0.1 && s < 0.108) c = scaled([220, 174, 98], shade);
    out = over(out, 0.78 * shade + 0.2, c, 1);
    // Moonlight along the top of the boiler.
    out = glow(
      out,
      clamp01(1 - (py - 0.56) / 0.01) * ml * 0.5,
      [170, 190, 230],
      0.22,
    );
  }
  // Chimney with a flared cap, and a brass dome.
  if (s > 0.028 && s < 0.04 && py > 0.506 && py < 0.562)
    out = over(out, 0.4, scaled([84, 80, 116], lit), 1);
  if (s > 0.022 && s < 0.046 && py > 0.498 && py <= 0.508)
    out = over(out, 0.45, scaled([110, 104, 146], lit), 1);
  out = over(
    out,
    0.55,
    scaled([226, 176, 98], 0.6 + 0.4 * ml),
    ellipseCover(s - 0.078, py - 0.56, 0.016, 0.014, 0.4),
  );
  // The cab: roof, walls and a warm window.
  if (s > 0.14 && s < 0.2) {
    if (py > 0.508 && py < 0.52) {
      out = over(out, 0.4, scaled([78, 74, 112], lit), 1);
    } else if (py >= 0.52 && py < 0.624) {
      out = over(
        out,
        0.8 * shade + 0.2,
        scaled([210, 128, 176], shade * lit),
        1,
      );
      if (s > 0.152 && s < 0.188 && py > 0.545 && py < 0.592) {
        out = over(out, 0.85, WARM, go);
        // The driver, a small dark figure at the glass.
        out = over(
          out,
          0.2,
          [60, 36, 40],
          ellipseCover(s - 0.17, py - 0.58, 0.012, 0.016, 0.5) * go,
        );
      }
    }
  }
  // A little brass whistle on the boiler.
  if (s > 0.1 && s < 0.108 && py > 0.538 && py <= 0.56)
    out = over(out, 0.6, scaled([226, 176, 98], 0.6 + 0.4 * ml), 1);
  // Running board, then wheels.
  if (py > 0.618 && py < 0.628 && s > 0 && s < 0.2)
    out = over(out, 0.28, [44, 44, 70], 1);
  for (const w of [0.035, 0.075, 0.115, 0.17]) {
    out = wheel(
      out,
      px,
      py,
      head - w,
      RAIL_Y - 0.016,
      w === 0.17 ? 0.014 : 0.019,
    );
  }
  return out;
}

function carriage(
  base: FieldSample,
  px: number,
  py: number,
  car: number,
  along: number,
): FieldSample {
  let out = base;
  const roofTop = 0.526 + 0.014 * (2 * along - 1) ** 2;
  const shade = 1 - 0.3 * clamp01((py - 0.53) / 0.09);
  const colour = CAR_COLOURS[car % 2] ?? CAR_COLOURS[0] ?? WARM;
  const paint = scaled(colour, shade * (0.75 + 0.25 * ml));
  if (py > roofTop && py < 0.626) {
    if (py < 0.542) {
      out = over(out, 0.5, scaled([120, 128, 190], 0.75 + 0.25 * ml), 1);
      out = glow(
        out,
        clamp01(1 - (py - roofTop) / 0.007) * ml * 0.6,
        [180, 198, 236],
        0.25,
      );
    } else {
      out = over(out, 0.8 * shade + 0.2, scaled(paint, 1.25), 1);
      // A cream stripe below the windows.
      if (py > 0.598 && py < 0.606)
        out = over(out, 0.62, scaled([232, 218, 196], 0.7 + 0.3 * ml), 1);
      if (py > 0.614) out = over(out, 0.28, [40, 42, 68], 1);
    }
  }
  // Windows with a few people in them.
  const { win, across } = windowAt(along);
  if (win >= 0 && py > 0.55 && py < 0.592) {
    const state = windowState(car, win);
    const warm = state.rose ? ROSE : WARM;
    const pane = state.lit * (1 - 0.3 * across * across) * go + 0.1 * (1 - go);
    out = over(
      out,
      0.2 + 0.7 * pane,
      scaled(warm, 0.3 + 0.7 * pane),
      clamp01((1 - Math.abs(across)) / 0.12),
    );
    // One passenger waves at the valley.
    if (car === 0 && win === 1) {
      const wave = Math.sin(u * TAU * 60);
      const hand = ellipseCover(
        wx0(across) - 0.014 - 0.004 * wave,
        py - 0.563 + 0.003 * wave,
        0.004,
        0.006,
        0.6,
      );
      out = over(out, 0.2, [60, 34, 42], hand * pane);
    }
    if (state.person) {
      const wx = across * 0.016;
      const headShape = ellipseCover(wx, py - 0.572, 0.0065, 0.0085, 0.5);
      const bodyShape = ellipseCover(wx, py - 0.592, 0.013, 0.01, 0.5);
      out = over(out, 0.2, [60, 34, 42], Math.max(headShape, bodyShape) * pane);
    }
  }
  // Bogies.
  for (const a of [0.2, 0.8]) {
    out = wheel(
      out,
      px,
      py,
      px + (along - a) * CAR_LEN,
      RAIL_Y - 0.0125,
      0.0125,
    );
  }
  return out;
}

function trainLayer(base: FieldSample, px: number, py: number): FieldSample {
  if (py < RAIL_Y - 0.15 * ZOOM || py > RAIL_Y + 0.002) return base;
  const slot = slotAt(px);
  if (slot.part === 'none') return base;
  // The train is drawn at its own measurements, then enlarged about the front wheel on the rail.
  const qx = head + (px - head) / ZOOM;
  const qy = RAIL_Y + (py - RAIL_Y) / ZOOM;
  if (slot.part === 'loco') return engine(base, qx, qy, slot.s);
  if (slot.part === 'car') return carriage(base, qx, qy, slot.car, slot.along);
  // Between carriages, a dark coupling.
  if (qy > 0.596 && qy < 0.612) return over(base, 0.24, [40, 40, 62], 1);
  return base;
}

/** The engine's lamp throws a beam along the line, with a glow around it. */
function headlight(base: FieldSample, px: number, py: number): FieldSample {
  if (go < 0.01) return base;
  const dx = px - head;
  const dy = py - (RAIL_Y - 0.055 * ZOOM);
  let out = base;
  out = glow(
    out,
    Math.exp(-(dx * dx + dy * dy) / 0.003) * go,
    [255, 240, 200],
    0.6,
  );
  if (dx > 0 && dx < 0.8) {
    const half = 0.008 + 0.05 * dx;
    const inside = Math.exp(-(((dy - 0.02 * dx) / half) ** 2));
    const dust = 0.7 + 0.3 * valueNoise(px * 50 + u * 15, py * 50, 4);
    out = glow(
      out,
      inside * dust * Math.exp(-dx / 0.5) * 0.7 * go,
      [255, 236, 190],
      0.4,
    );
  }
  return out;
}

/** Smoke from the chimney, lit warm from below near the engine and pale blue further off. */
function smoke(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  for (const puff of puffs) {
    if (puff.alpha < 0.02) continue;
    const dx = px - puff.x;
    const dy = py - puff.y;
    if (Math.abs(dx) > puff.radius * 1.4 || Math.abs(dy) > puff.radius * 1.4)
      continue;
    const edge = 0.7 + 0.5 * valueNoise(dx * 90 + puff.age * 6, dy * 90, 8);
    const cover =
      clamp01((1 - Math.hypot(dx, dy) / (puff.radius * edge)) * 2.5) *
      Math.min(1, puff.alpha * 1.4);
    if (cover < 0.01) continue;
    const warmth = (1 - puff.age) * 0.5;
    const light = 0.6 + 0.4 * ml;
    out = over(
      out,
      0.55 + 0.2 * ml - 0.1 * puff.age,
      [
        mix(120, 190, warmth) * light,
        mix(132, 160, warmth) * light,
        mix(160, 140, warmth) * light,
      ],
      cover * 0.9,
    );
  }
  return out;
}

/** A signal post at the end of the viaduct with a rose lamp that glows as the train passes. */
function signal(base: FieldSample, px: number, py: number): FieldSample {
  const x = 0.62;
  let out = base;
  if (Math.abs(px - x) < 0.0025 && py > RAIL_Y - 0.1 && py < RAIL_Y)
    out = over(out, 0.3, [30, 32, 52], 1);
  const near = clamp01(1 - Math.abs(head - x) / 0.5);
  const lamp = 0.35 + 0.65 * near * go;
  const d2 = (px - x) ** 2 + (py - (RAIL_Y - 0.1)) ** 2;
  out = over(
    out,
    0.4 + 0.5 * lamp,
    scaled(ROSE, 0.5 + 0.5 * lamp),
    ellipseCover(px - x, py - (RAIL_Y - 0.1), 0.006, 0.006, 0.5),
  );
  return glow(out, Math.exp(-d2 / 0.0004) * lamp * 0.8, ROSE, 0.35);
}

/** Two small cottage windows on the far hillside; one lamp brightens as the train passes, as if answering it. */
function cottage(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const windows = [
    { x: -0.34, y: ridge(-0.34, true) + 0.03, answer: 0 },
    { x: -0.3, y: ridge(-0.3, true) + 0.036, answer: 1 },
  ];
  for (const w of windows) {
    const near = clamp01(1 - Math.abs(head - w.x) / 0.35) * go;
    const lamp =
      0.55 + 0.45 * (w.answer ? near : 0.6 + 0.4 * Math.sin(u * TAU * 3));
    const dx = px - w.x;
    const dy = py - w.y;
    out = over(
      out,
      0.5 + 0.4 * lamp,
      scaled(WARM, 0.5 + 0.5 * lamp),
      ellipseCover(dx, dy, 0.006, 0.005, 0.4),
    );
    out = glow(
      out,
      Math.exp(-(dx * dx + dy * dy) / 0.0003) * lamp * 0.6,
      WARM,
      0.3,
    );
  }
  return out;
}

/** Reeds and cattails along the near bank, swaying, with a few fireflies above them. */
function foreground(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  const bank = 0.95 + 0.02 * fbm(px * 8, 0.3, 3, 60);
  if (py > bank) out = over(out, 0.1, [6, 10, 18], 1);
  const cell = Math.floor(px * 44);
  if (hash2(cell, 1, 40) > 0.35) {
    const top = 0.96 - 0.12 * hash2(cell, 3, 40);
    const sway = 0.006 * Math.sin(u * TAU + cell) * clamp01((bank - py) / 0.1);
    const centre = (cell + 0.5 + (hash2(cell, 2, 40) - 0.5) * 0.5) / 44 + sway;
    if (py > top && Math.abs(px - centre) < 0.0022)
      out = over(out, 0.14, [8, 14, 24], 1);
    if (py > top && py < top + 0.028 && Math.abs(px - centre) < 0.0042)
      out = over(out, 0.2, [60, 40, 38], 1);
  }
  for (let i = 0; i < 6; i++) {
    const fx = (hash2(i, 1, 70) - 0.5) * 1.5 + 0.06 * Math.sin(u * TAU * 2 + i);
    const fy =
      0.85 + 0.08 * hash2(i, 2, 70) + 0.015 * Math.sin(u * TAU * 3 + i * 2);
    const blink = Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 4 + i * 2.1), 3);
    const d2 = (px - fx) ** 2 + (py - fy) ** 2;
    out = glow(
      out,
      Math.exp(-d2 / 0.00005) * (0.2 + 0.8 * blink),
      [220, 255, 170],
      0.5,
    );
  }
  return out;
}

/** A train crossing a moonlit valley on a stone viaduct, its windows glowing. */
export const nightTrainField: Field = (x, y, t, aspect) => {
  prepare(t, aspect);
  const px = ((x - 0.5) * aspect) / scale;
  const py = (y - 0.5) / scale + 0.5;
  let sample = sky(px, Math.min(py, 0.62));
  sample = land(sample, px, py);
  if (py >= WATER_Y) sample = water(px, py);
  sample = viaduct(sample, px, py);
  sample = cottage(sample, px, py);
  sample = signal(sample, px, py);
  sample = trainLayer(sample, px, py);
  sample = smoke(sample, px, py);
  sample = headlight(sample, px, py);
  sample = foreground(sample, px, py);
  const vignette = clamp01(1.15 - Math.hypot(x - 0.5, (y - 0.5) * 0.9) * 1.1);
  return {
    brightness: clamp01(sample.brightness * (0.7 + 0.3 * vignette)),
    r: sample.r * (0.75 + 0.25 * vignette),
    g: sample.g * (0.75 + 0.25 * vignette),
    b: sample.b * (0.75 + 0.25 * vignette),
  };
};
