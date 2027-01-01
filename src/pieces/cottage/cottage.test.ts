import { describe, expect, it } from 'vitest';
import {
  CHIMNEY,
  FLAKE_COUNT,
  LOOP,
  SMOKE_PUFFS,
  SNOW_BOTTOM,
  SNOW_TOP,
  flakePosition,
  nightAmount,
  pinePosition,
  smokePuff,
  starAlpha,
  windowGlow,
  SHOOT_START,
  SHOOT_LENGTH,
  shootingStar,
  lanternGlow,
  fencePost,
  driftMound,
  driftBlocksDoor,
  footprint,
  FOOTPRINTS,
  DOOR_X,
  snowBuild,
  moonAmount,
} from './cottage';

describe('cottage', () => {
  it('keeps flakes inside the snow box', () => {
    for (let i = 0; i < FLAKE_COUNT; i += 7) {
      for (let t = 0; t < LOOP; t += 3.3) {
        const p = flakePosition(i, t);
        expect(p.y).toBeLessThanOrEqual(SNOW_TOP + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(SNOW_BOTTOM - 1e-9);
      }
    }
  });

  it('loops without a seam', () => {
    for (let i = 0; i < 40; i++) {
      const a = flakePosition(i, 0.0);
      const b = flakePosition(i, LOOP);
      expect(b.x).toBeCloseTo(a.x, 6);
      expect(b.y).toBeCloseTo(a.y, 6);
    }
  });

  it('darkens to night at mid-loop and returns', () => {
    expect(nightAmount(0)).toBeCloseTo(0, 6);
    expect(nightAmount(LOOP / 2)).toBeCloseTo(1, 6);
    expect(nightAmount(LOOP)).toBeCloseTo(0, 6);
  });

  it('warms the window at night, and keeps it lit', () => {
    expect(windowGlow(LOOP / 2)).toBeGreaterThan(windowGlow(0));
    for (let t = 0; t < LOOP; t += 1.1) {
      expect(windowGlow(t)).toBeGreaterThan(0.4);
      expect(windowGlow(t)).toBeLessThanOrEqual(1);
    }
  });

  it('lifts smoke from the chimney and fades it out', () => {
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      for (let t = 0; t < 20; t += 0.9) {
        const p = smokePuff(i, t);
        expect(p.y).toBeGreaterThanOrEqual(CHIMNEY.y);
        expect(p.opacity).toBeGreaterThanOrEqual(0);
        expect(p.opacity).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('reveals stars only as the night deepens', () => {
    for (let i = 0; i < 20; i++) {
      expect(starAlpha(i, 0)).toBe(0);
      expect(starAlpha(i, LOOP / 2)).toBeGreaterThanOrEqual(0);
    }
  });

  it('places pines on both sides, clear of the cottage', () => {
    for (let i = 0; i < 8; i++) {
      expect(Math.abs(pinePosition(i).x)).toBeGreaterThan(1.8);
    }
  });

  it('streaks one shooting star in the deep night only', () => {
    expect(shootingStar(0).alpha).toBe(0);
    expect(shootingStar(SHOOT_START - 1).alpha).toBe(0);
    expect(shootingStar(SHOOT_START + SHOOT_LENGTH / 2).alpha).toBeGreaterThan(
      0.9,
    );
    expect(shootingStar(SHOOT_START + SHOOT_LENGTH + 1).alpha).toBe(0);
    expect(shootingStar(SHOOT_START + LOOP).alpha).toBeCloseTo(
      shootingStar(SHOOT_START).alpha,
      6,
    );
  });

  it('keeps the lantern lit and the fence off the path', () => {
    for (let t = 0; t < LOOP; t += 1.3) {
      expect(lanternGlow(t)).toBeGreaterThan(0.4);
      expect(lanternGlow(t)).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < 8; i++) {
      expect(Math.abs(fencePost(i).x)).toBeGreaterThan(1.2);
    }
    expect(driftMound(0).r).toBeGreaterThan(0.3);
  });

  it('keeps the doorway clear and leads footprints to it', () => {
    for (let i = 0; i < 7; i++) {
      if (!driftBlocksDoor(i)) {
        expect(Math.abs(driftMound(i).x - DOOR_X)).toBeGreaterThanOrEqual(0.8);
      }
    }
    expect(Array.from({ length: 7 }, (_, i) => driftBlocksDoor(i))).toContain(
      true,
    );
    const last = footprint(FOOTPRINTS - 1);
    expect(Math.abs(last.x - DOOR_X)).toBeLessThan(0.4);
    expect(last.z).toBeLessThan(footprint(0).z);
  });

  it('builds snow and raises the moon as night deepens, then resets', () => {
    expect(snowBuild(LOOP / 2)).toBeGreaterThan(snowBuild(0));
    expect(snowBuild(LOOP)).toBeCloseTo(snowBuild(0), 6);
    expect(moonAmount(0)).toBe(0);
    expect(moonAmount(LOOP / 2)).toBeGreaterThan(0.9);
  });
});
