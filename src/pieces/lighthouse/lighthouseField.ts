import type { Field, FieldSample } from '../../ascii/field';
import { clamp01, fbm, hash2, mix, valueNoise } from '../../ascii/helpers';
import {
  HORIZON,
  LAMP,
  PERIOD,
  answerAt,
  beamCover,
  beamPower,
  beamTargetX,
  boatLight,
  boatVisible,
  boatX,
  ellipseCover,
  GULL_COUNT,
  gullFlight,
  nightAt,
  wrap,
} from './lighthouse';

type Rgb = readonly [number, number, number];

const TAU = Math.PI * 2;
const TOWER = {
  x: LAMP.x,
  top: 0.34,
  base: 0.63,
  topHalf: 0.04,
  baseHalf: 0.068,
};
const STRIPE: Rgb = [208, 92, 112];
const CREAM: Rgb = [238, 226, 208];
const WARM: Rgb = [255, 226, 160];

let frameKey = Number.NaN;
let frameAspect = Number.NaN;
let u = 0;
let night = 0;
let power = 1;
let target = 0;
let boatAt = 0;
let boatSee = 0;
let lit = 0;
let answer = 0;
let scale = 1;
let boatZoom = 1;
let gullTime = 0;
function prepare(t: number, aspect: number): void {
  if (t === frameKey && aspect === frameAspect) return;
  frameKey = t;
  frameAspect = aspect;
  u = wrap(t) / PERIOD;
  night = nightAt(t);
  power = beamPower(t);
  target = beamTargetX(t);
  boatAt = boatX(t);
  gullTime = t;
  boatSee = boatVisible(t);
  lit = boatLight(t);
  answer = answerAt(t);
  // Narrow screens zoom in a little (never below 0.7) so the tower and boat stay readable.
  scale = Math.max(0.7, Math.min(1, aspect / 0.85));
  // On phones the boat grows too (up to 1.6x), so its hull and sail still read.
  boatZoom = 1 + (1 - scale) * 2;
}

/** 1 away from the boat, dropping toward 0.2 right on it, so the beam never hides its hull and sail. */
function clearOfBoat(px: number, py: number): number {
  const bx = (px - boatAt) / (0.07 * boatZoom);
  const by = (py - HORIZON) / (0.1 * boatZoom);
  return 1 - 0.8 * Math.exp(-(bx * bx + by * by)) * boatSee;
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

/** Dusk sky: rose at the horizon deepening to blue, with stars and a thin moon. */
function sky(px: number, py: number): FieldSample {
  const h = clamp01((HORIZON - py) / 0.55);
  const haze = (1 - h) * (1 - h) * (1 - 0.4 * night);
  let out: FieldSample = {
    brightness: 0.3 + 0.26 * haze + 0.08 * fbm(px * 4, py * 6, 3, 5),
    r: mix(30, 48, 1 - h) + 130 * haze,
    g: mix(38, 58, 1 - h) + 80 * haze,
    b: mix(84, 104, 1 - h) + 60 * haze,
  };
  // Stars come out as the night deepens.
  const cell = hash2(Math.floor(px * 90), Math.floor(py * 90), 2);
  if (cell > 0.965 && py < HORIZON - 0.04) {
    const twinkle = 0.55 + 0.45 * Math.sin(u * TAU * 5 + cell * 90);
    out = glow(out, night * twinkle * 0.9, [236, 236, 255], 0.5);
  }
  // A thin moon high on the right.
  const mx = px - 0.3;
  const my = py - 0.14;
  const disc = ellipseCover(mx, my, 0.034, 0.034, 0.2);
  const bite = ellipseCover(mx - 0.02, my + 0.008, 0.032, 0.032, 0.2);
  const crescent = clamp01(disc - bite);
  out = over(out, 0.85, [250, 240, 214], crescent * (0.4 + 0.6 * night));
  out = glow(
    out,
    Math.exp(-((mx * mx + my * my) / 0.006)) * night,
    [210, 214, 240],
    0.12,
  );
  return out;
}

/** The sea in rows that crowd together toward the horizon, with the beam's path on it. */
function sea(px: number, py: number): FieldSample {
  const d = py - HORIZON;
  const near = clamp01(d / 0.5);
  const warp = 0.9 * fbm(px * 7, py * 18, 3, 9);
  const row = Math.sqrt(Math.max(d, 0)) * 52 - u * TAU * 6 + warp + px * 3;
  const crest = Math.pow(0.5 + 0.5 * Math.sin(row), 3);
  let out: FieldSample = {
    brightness: 0.36 + 0.1 * near + 0.26 * crest,
    r: mix(62, 30, near) + 28 * crest,
    g: mix(88, 56, near) + 36 * crest,
    b: mix(136, 100, near) + 40 * crest,
  };
  // Long swells roll in under the near water and lift it, with foam on their tops.
  const swell = 0.5 + 0.5 * Math.sin(d * 22 - u * TAU * 3 + px * 2.2 + warp);
  const lift = Math.pow(swell, 4) * near;
  out = glow(out, lift * 0.55, [120, 156, 206], 0.3);
  const fleck = valueNoise(px * 55 + u * 30, d * 95, 4);
  out = glow(
    out,
    clamp01((fleck - 0.72) * 5) * lift * 1.2 * near,
    [236, 242, 250],
    0.45,
  );
  // The sky's last rose glows along the horizon.
  out = glow(
    out,
    Math.exp(-(d * d) / 0.0016) * (1 - 0.6 * night),
    [220, 130, 130],
    0.22,
  );
  // Where the beam lands the crests catch the light and glitter.
  const spot = ellipseCover(px - target, d, 0.12, 0.04 + 0.08 * near, 0.9);
  const path = beamCover(px, py, target);
  const sparkle =
    hash2(Math.floor(px * 70), Math.floor(d * 160 + u * 40), 6) > 0.8 ? 1 : 0.5;
  out = glow(
    out,
    (spot * (0.35 + 0.65 * crest) * sparkle + path * 0.25) *
      power *
      clearOfBoat(px, py),
    WARM,
    0.55,
  );
  // The moon's thin path.
  const moonPath =
    Math.exp(-(((px - 0.3) * 18) ** 2)) * (0.4 + 0.6 * crest) * night;
  out = glow(out, moonPath * 0.5 * clamp01(d / 0.02), [226, 224, 236], 0.2);
  return out;
}

/** A dark rock and the striped tower, lit by the lamp's glow from within. */
function lighthouse(base: FieldSample, px: number, py: number): FieldSample {
  let out = base;
  // The rock.
  const rockTop =
    0.62 +
    0.03 * fbm(px * 30, 0.5, 3, 11) -
    0.12 * Math.max(0, 1 - Math.abs(px - TOWER.x) / 0.16) ** 1.5;
  if (py > rockTop && Math.abs(px - TOWER.x) < 0.19 && py < 0.7) {
    const edge = 1 - Math.abs(px - TOWER.x) / 0.19;
    const grain = fbm(px * 40, py * 40, 3, 12);
    out = over(
      out,
      0.14 + 0.14 * grain,
      [34 + 30 * grain, 34 + 24 * grain, 46 + 20 * grain],
      clamp01(edge * 12),
    );
    // Foam where the water meets it.
    out = glow(
      out,
      clamp01(1 - (py - rockTop - 0.055) / 0.01) * edge * 0.5,
      [230, 236, 244],
      0.3,
    );
  }
  // The tower.
  const k = clamp01((py - TOWER.top) / (TOWER.base - TOWER.top));
  const half = mix(TOWER.topHalf, TOWER.baseHalf, k);
  const dx = px - TOWER.x;
  if (py > TOWER.top && py < TOWER.base && Math.abs(dx) < half) {
    const band = (py - TOWER.top) / 0.05;
    const stripe = Math.floor(band) % 2 === 0;
    // Stripe edges blend softly so the tower reads as a rounded form.
    const blend = clamp01(Math.abs(band - Math.round(band)) / 0.12);
    const colour: Rgb = stripe ? STRIPE : CREAM;
    const other: Rgb = stripe ? CREAM : STRIPE;
    const mixed: Rgb = [
      mix(other[0], colour[0], 0.5 + 0.5 * blend),
      mix(other[1], colour[1], 0.5 + 0.5 * blend),
      mix(other[2], colour[2], 0.5 + 0.5 * blend),
    ];
    const n = dx / half;
    // Light falls from the beam side (right), so the left of the tower is in shade; it rounds off at the edges.
    const shade = (0.5 + 0.5 * clamp01(0.5 + 0.6 * n)) * (1 - 0.18 * n * n);
    const rim = clamp01(1 - (half - Math.abs(dx)) / 0.006);
    out = over(
      out,
      mix(stripe ? 0.73 : 0.56, stripe ? 0.56 : 0.9, 0.5 + 0.5 * blend) *
        (0.72 + 0.28 * shade) *
        (1 - 0.1 * night),
      [mixed[0] * shade, mixed[1] * shade, mixed[2] * shade],
      clamp01((half - Math.abs(dx)) / 0.004),
    );
    out = glow(out, rim * (n > 0 ? 0.5 : 0.15) * power, WARM, 0.15);
    // A small door and a window.
    if (py > 0.58 && Math.abs(dx + 0.002) < 0.009)
      out = over(out, 0.24, [88, 52, 56], 1);
    if (Math.abs(py - 0.5) < 0.008 && Math.abs(dx) < 0.006)
      out = over(out, 0.8, WARM, 1);
  }
  // The gallery rail and the lantern room.
  const galleryY = TOWER.top - 0.01;
  if (Math.abs(py - galleryY) < 0.007 && Math.abs(px - TOWER.x) < 0.064)
    out = over(out, 0.55, [150, 120, 130], 1);
  // Posts of the rail.
  if (
    py < galleryY &&
    py > galleryY - 0.022 &&
    Math.abs(px - TOWER.x) < 0.064 &&
    Math.floor((px - TOWER.x + 0.064) / 0.016) % 2 === 0
  )
    out = over(out, 0.45, [130, 104, 118], 0.8);
  const room = ellipseCover(
    px - TOWER.x,
    py - (TOWER.top - 0.04),
    0.032,
    0.032,
    0.3,
  );
  const flicker = 0.92 + 0.08 * Math.sin(u * TAU * 11);
  out = over(out, 0.95 * flicker, [255, 240, 190], room * power);
  // The roof and its tip.
  const roofK = clamp01((TOWER.top - 0.065 - py) / 0.05);
  if (
    py < TOWER.top - 0.064 &&
    py > TOWER.top - 0.118 &&
    Math.abs(px - TOWER.x) < 0.044 * (1 - roofK)
  )
    out = over(out, 0.5, [170, 84, 106], 1);
  // The glow around the lamp.
  const d2 = (px - LAMP.x) ** 2 + (py - LAMP.y) ** 2;
  out = glow(out, Math.exp(-d2 / 0.0012) * power * 0.9, WARM, 0.5);
  out = glow(out, Math.exp(-d2 / 0.012) * power * 0.35, [255, 200, 150], 0.2);
  return out;
}

/** The beam through the evening air, with dust in it. */
function beam(base: FieldSample, px: number, py: number): FieldSample {
  const c = beamCover(px, py, target);
  if (c < 0.01) return base;
  const dust = 0.7 + 0.3 * valueNoise(px * 60 + u * 20, py * 60, 7);
  const amount =
    Math.min(1, c * 1.3) *
    dust *
    power *
    (0.75 + 0.25 * night) *
    clearOfBoat(px, py);
  return glow(base, amount, [255, 240, 196], 0.7);
}

/** The far boat: hull, sail, a lantern, and a faint reflection. It brightens when the beam finds it. */
function boat(base: FieldSample, px: number, py: number): FieldSample {
  if (boatSee <= 0.001) return base;
  let out = base;
  const bx = ((px - boatAt) * 0.33) / boatZoom;
  const by = ((py - (HORIZON + 0.03 * boatZoom)) * 0.33) / boatZoom;
  const dusk = 0.5 + 0.5 * lit;
  // Reflection: a short dim streak under the hull.
  const refl = ellipseCover(bx, by - 0.02, 0.01, 0.022, 0.8) * boatSee;
  out = glow(out, refl * (0.15 + 0.5 * lit), WARM, 0.2);
  // Hull.
  const hullW = 0.03 * (1 - clamp01(by / 0.012) * 0.35);
  if (by > -0.002 && by < 0.012 && Math.abs(bx) < hullW)
    out = over(
      out,
      0.36 + 0.5 * lit,
      [120 + 120 * lit, 78 + 120 * lit, 84 + 100 * lit],
      boatSee,
    );
  // Sail: a tall triangle leaning to the stern, with a smaller jib.
  const sailK = clamp01(-by / 0.05);
  if (by < -0.002 && by > -0.052 && Math.abs(bx + 0.004) < 0.018 * (1 - sailK))
    out = over(
      out,
      0.55 + 0.4 * lit,
      [200 * dusk + 40, 190 * dusk + 36, 190 * dusk + 40],
      boatSee,
    );
  const jibK = clamp01(-by / 0.034);
  if (
    by < -0.002 &&
    by > -0.034 &&
    bx > 0.008 &&
    bx < 0.008 + 0.016 * (1 - jibK)
  )
    out = over(
      out,
      0.5 + 0.4 * lit,
      [226 * dusk + 20, 150 * dusk + 20, 160 * dusk + 24],
      boatSee,
    );
  // The lantern at the masthead.
  const lx = bx + 0.004;
  const ly = by + 0.056;
  out = glow(
    out,
    Math.exp(-(lx * lx + ly * ly) / 0.00004) * boatSee,
    [255, 232, 180],
    0.5,
  );
  // A glow of light around the whole boat when the beam is on it.
  out = glow(
    out,
    Math.exp(-(bx * bx + (by + 0.02) ** 2) / 0.0016) * lit * 0.4,
    WARM,
    0.35,
  );
  // The boat answers: a rose flash at its lantern with a ring and sparkles.
  if (answer > 0.01) {
    const ring = Math.abs(
      Math.hypot(lx, ly * 1.1) - (0.02 + 0.03 * (1 - answer)),
    );
    out = glow(
      out,
      clamp01(1 - ring / 0.004) * answer * 0.9,
      [255, 190, 200],
      0.5,
    );
    out = glow(
      out,
      Math.exp(-(lx * lx + ly * ly) / 0.00012) * answer,
      [255, 170, 190],
      0.5,
    );
    for (let i = 0; i < 6; i++) {
      const phase = (u * 12 + hash2(i, 3, 5)) % 1;
      const sx = (hash2(i, 4, 5) - 0.5) * 0.07;
      const sy = -phase * 0.05;
      const d = Math.hypot(lx - sx, ly - 0.0 - sy);
      if (d < 0.007)
        out = glow(
          out,
          clamp01((0.007 - d) / 0.004) * answer * Math.sin(phase * Math.PI),
          [255, 236, 214],
          0.5,
        );
    }
  }
  return out;
}

/** A small buoy in the near water: it bobs on the swell and blinks a rose light, out of step with the beam. */
function buoy(base: FieldSample, px: number, py: number): FieldSample {
  const bob = 0.006 * Math.sin(u * TAU * 3 + 1.3);
  const bx = (px - 0.17) * 0.7;
  const by = (py - (0.77 + bob)) * 0.7;
  let out = base;
  // A faint reflection under it.
  out = glow(
    out,
    ellipseCover(bx, by - 0.03, 0.012, 0.03, 0.9) * 0.25,
    [255, 170, 190],
    0.15,
  );
  // Rose body with a cream band, and a thin mast.
  if (
    by > -0.012 &&
    by < 0.012 &&
    Math.abs(bx) < 0.02 * (1 - 0.5 * (by / 0.012))
  )
    out = over(
      out,
      Math.abs(by) < 0.003 ? 0.85 : 0.55,
      Math.abs(by) < 0.003 ? CREAM : STRIPE,
      1,
    );
  if (by < -0.012 && by > -0.04 && Math.abs(bx) < 0.0035)
    out = over(out, 0.5, [150, 120, 130], 1);
  // The light blinks twice every few seconds.
  const blink = Math.max(
    Math.pow(Math.max(0, Math.sin(u * TAU * 8)), 6),
    0.6 * Math.pow(Math.max(0, Math.sin(u * TAU * 8 + 0.9)), 6),
  );
  const lx = bx;
  const ly = by + 0.044;
  const flare = Math.exp(-(lx * lx + ly * ly) / 0.00006);
  out = glow(out, flare * (0.35 + 0.65 * blink), [255, 180, 196], 0.55);
  out = glow(
    out,
    Math.exp(-(lx * lx + ly * ly) / 0.0016) * blink * 0.5,
    [255, 150, 176],
    0.25,
  );
  return out;
}

/** A thin bright seam where the sea meets the sky. */
function horizonLine(base: FieldSample, py: number): FieldSample {
  const k = clamp01(1 - Math.abs(py - HORIZON) / 0.005);
  return glow(base, k * (0.55 - 0.2 * night), [240, 176, 176], 0.4);
}

/** A few gulls cross the evening sky in the last phase; the beam lights them as it passes. */
function gulls(base: FieldSample, px: number, py: number): FieldSample {
  const g = gullFlight(gullTime);
  if (g.visible <= 0.001) return base;
  let out = base;
  for (let i = 0; i < GULL_COUNT; i++) {
    const gx = (px - g.x + i * 0.16) / (1 - 0.18 * i);
    const gy = py - (g.y + i * 0.05 + 0.012 * Math.sin(g.flap * 0.5 + i));
    const wing = Math.abs(gx);
    if (wing > 0.06) continue;
    // An M-shaped gull: wings rise from a low body to a peak, then droop at the tips.
    const arch = (g.flap + i * 1.7) % TAU;
    const spread = 0.55 + 0.45 * Math.sin(arch);
    const w = wing / 0.03;
    const shape = w < 1 ? w : Math.max(0, 2 - w);
    const line = gy + 0.034 * spread * shape - 0.004;
    const thick = 0.0085 - 0.005 * clamp01(wing / 0.06);
    if (Math.abs(line) < thick) {
      const near = clamp01(beamCover(px, py, target) * 6);
      out = over(
        out,
        0.7 + 0.3 * near,
        [236 + 14 * near, 232 + 8 * near, 236],
        g.visible,
      );
    }
  }
  return out;
}

/** A lighthouse beam sweeping the sea at dusk, lighting a far-off boat as it passes. */
export const lighthouseField: Field = (x, y, t, aspect) => {
  prepare(t, aspect);
  const px = ((x - 0.5) * aspect) / scale;
  const py = (y - 0.5) / scale + 0.5;
  let sample = py < HORIZON ? sky(px, py) : sea(px, py);
  sample = beam(sample, px, py);
  sample = boat(sample, px, py);
  sample = buoy(sample, px, py);
  sample = horizonLine(sample, py);
  sample = gulls(sample, px, py);
  sample = lighthouse(sample, px, py);
  const vignette = clamp01(1.15 - Math.hypot(x - 0.5, (y - 0.5) * 0.9) * 1.1);
  return {
    brightness: clamp01(sample.brightness * (0.55 + 0.45 * vignette)),
    r: sample.r * (0.6 + 0.4 * vignette),
    g: sample.g * (0.6 + 0.4 * vignette),
    b: sample.b * (0.6 + 0.4 * vignette),
  };
};
