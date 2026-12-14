import { describe, expect, it } from 'vitest';
import {
  FLAKE_COUNT,
  FLOOR_Y,
  LOOP,
  autoAgitation,
  autoTilt,
  decayAgitation,
  groundHeight,
  insideGlobe,
  kickAgitation,
  makeFlakes,
  starGlow,
  stepFlake,
  windowGlow,
} from './snowGlobe';

describe('snow globe', () => {
  it('starts with a deterministic snowfall inside the glass', () => {
    const a = makeFlakes();
    const b = makeFlakes();
    expect(a).toHaveLength(FLAKE_COUNT);
    expect(a[7]?.x).toBe(b[7]?.x);
    for (const f of a) expect(insideGlobe(f.x, f.y, f.z)).toBe(true);
  });

  it('has a hill that peaks in the middle and stays above the floor', () => {
    expect(groundHeight(0, 0)).toBeGreaterThan(groundHeight(1, 0));
    for (const [x, z] of [
      [0, 0],
      [1, 0.4],
      [-0.9, -0.6],
      [1.1, 0],
    ] as const) {
      expect(groundHeight(x, z)).toBeGreaterThan(FLOOR_Y);
    }
  });

  it('keeps every flake inside the glass while shaken hard', () => {
    const flakes = makeFlakes();
    let t = 0;
    for (let i = 0; i < 600; i++) {
      t += 1 / 30;
      for (const f of flakes) stepFlake(f, 1 / 30, 1, t);
    }
    for (const f of flakes) {
      expect(Number.isFinite(f.x + f.y + f.z)).toBe(true);
      expect(insideGlobe(f.x, f.y, f.z)).toBe(true);
    }
  });

  it('lifts resting flakes when shaken and lets them settle when calm', () => {
    const flakes = makeFlakes(60);
    let t = 0;
    for (let i = 0; i < 1500; i++) {
      t += 1 / 30;
      for (const f of flakes) stepFlake(f, 1 / 30, 0, t);
    }
    expect(flakes.every((f) => f.rest)).toBe(true);
    for (let i = 0; i < 30; i++) {
      t += 1 / 30;
      for (const f of flakes) stepFlake(f, 1 / 30, 0.9, t);
    }
    expect(flakes.some((f) => !f.rest)).toBe(true);
  });

  it('does not move with no time passing', () => {
    const f = makeFlakes(1)[0];
    if (!f) throw new Error('no flake');
    const before = { x: f.x, y: f.y, z: f.z };
    stepFlake(f, 0, 1, 3);
    expect({ x: f.x, y: f.y, z: f.z }).toEqual(before);
  });

  it('fades a shake and caps a kick', () => {
    expect(decayAgitation(1, 2)).toBeLessThan(0.5);
    expect(decayAgitation(0.5, 0)).toBe(0.5);
    expect(kickAgitation(0.8, 0.9)).toBe(1);
    expect(kickAgitation(0.2, -1)).toBe(0.2);
  });

  it('stirs on its own once per loop with no seam', () => {
    expect(autoAgitation(5)).toBe(0);
    expect(autoAgitation(15)).toBeGreaterThan(0.4);
    expect(autoAgitation(35)).toBe(0);
    for (const t of [0, 14, 20, 33]) {
      expect(autoAgitation(t)).toBeCloseTo(autoAgitation(t + LOOP), 6);
      expect(windowGlow(t)).toBeCloseTo(windowGlow(t + LOOP), 6);
      expect(starGlow(t)).toBeCloseTo(starGlow(t + LOOP), 6);
      expect(autoTilt(t)).toBeCloseTo(autoTilt(t + LOOP), 6);
    }
  });

  it('glows the window and star as the snow settles, then rests', () => {
    expect(windowGlow(0)).toBeCloseTo(0.55, 6);
    expect(windowGlow(32)).toBeGreaterThan(0.95);
    expect(starGlow(5)).toBe(0);
    expect(starGlow(32)).toBeGreaterThan(0.9);
    expect(starGlow(39.9)).toBeCloseTo(0, 1);
  });
});
