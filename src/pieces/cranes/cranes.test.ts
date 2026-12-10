import { describe, expect, it } from 'vitest';
import {
  CRANE_COUNT,
  FLOCK_COUNT,
  GOLD_INDEX,
  goldPresence,
  ribbonHalfWidth,
  ribbonStrength,
  TRAIL_POINTS,
  TRAIL_CRANES,
  craneWorld,
  duskAt,
  shadeColours,
  triangleShade,
  FLECK_COUNT,
  LOOP,
  SCATTER_AT,
  cloudAt,
  craneParts,
  cranePose,
  fleckAt,
  flattenTriangles,
  flockAt,
  formationSlot,
  scatterAt,
  scatterVector,
  skyAt,
} from './cranes';

describe('cranes timeline', () => {
  it('loops without a seam', () => {
    for (const t of [0, 5.5, 18, 31]) {
      expect(scatterAt(t)).toBeCloseTo(scatterAt(t + LOOP), 6);
      expect(flockAt(t).x).toBeCloseTo(flockAt(t + LOOP).x, 6);
      expect(flockAt(t).bank).toBeCloseTo(flockAt(t + LOOP).bank, 6);
      expect(skyAt(t).top[0]).toBeCloseTo(skyAt(t + LOOP).top[0], 6);
      const a = cranePose(3, t, 0.4);
      const b = cranePose(3, t + LOOP, 0.4);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(a.flap).toBeCloseTo(b.flap, 6);
      expect(cloudAt(2, t).x).toBeCloseTo(cloudAt(2, t + LOOP).x, 6);
      expect(fleckAt(7, t).y).toBeCloseTo(fleckAt(7, t + LOOP).y, 6);
    }
  });

  it('scatters on its own near the middle of the loop and not at the start', () => {
    expect(scatterAt(SCATTER_AT)).toBeCloseTo(1, 6);
    expect(scatterAt(0)).toBeLessThan(0.001);
  });

  it('keeps the flock in a V and apart from one another', () => {
    expect(formationSlot(0)).toEqual({ x: 0, z: 0 });
    for (let i = 1; i < FLOCK_COUNT; i++) {
      expect(formationSlot(i).z).toBeLessThan(0);
      for (let j = 0; j < i; j++) {
        const a = formationSlot(i);
        const b = formationSlot(j);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.3);
      }
    }
  });

  it('flies the cranes apart when scattered, and leaves them alone when not', () => {
    for (let i = 0; i < FLOCK_COUNT; i++) {
      const still = scatterVector(i, 0);
      expect(Math.abs(still.x) + Math.abs(still.y) + Math.abs(still.z)).toBe(0);
      const v = scatterVector(i, 1);
      expect(Math.hypot(v.x, v.z)).toBeGreaterThan(1);
    }
  });

  it('stays finite for odd times and keeps flecks in range', () => {
    for (const t of [-5, 0, 1e6, Number.MAX_SAFE_INTEGER]) {
      const pose = cranePose(2, t, 1);
      for (const v of Object.values(pose))
        expect(Number.isFinite(v)).toBe(true);
    }
    for (let i = 0; i < FLECK_COUNT; i++) {
      const f = fleckAt(i, 12.3);
      expect(f.alpha).toBeGreaterThanOrEqual(0);
      expect(f.alpha).toBeLessThanOrEqual(1);
    }
  });

  it('builds a crane from flat triangles', () => {
    const parts = craneParts();
    expect(parts.body.length).toBeGreaterThanOrEqual(10);
    expect(parts.wing.length).toBeGreaterThanOrEqual(2);
    const positions = flattenTriangles(parts.wing);
    expect(positions.length).toBe(parts.wing.length * 9);
    expect(positions.every(Number.isFinite)).toBe(true);
  });

  it('shades the folds, so the paper has creases', () => {
    const parts = craneParts();
    const wing = shadeColours('wing', parts.wing.length);
    expect(new Set(Array.from(wing)).size).toBeGreaterThan(2);
    expect(triangleShade('body', 0)).not.toBe(triangleShade('body', 4));
    expect(
      Array.from(shadeColours('body', parts.body.length)).every(
        (v) => v > 0.5 && v < 1.2,
      ),
    ).toBe(true);
  });

  it('places cranes in the world without a seam and dusk comes and goes', () => {
    for (const i of TRAIL_CRANES) {
      const a = craneWorld(i, 7, 0.3);
      const b = craneWorld(i, 7 + LOOP, 0.3);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(a.z).toBeCloseTo(b.z, 6);
    }
    expect(duskAt(0)).toBe(0);
    expect(duskAt(30)).toBeGreaterThan(0.9);
    expect(duskAt(35.9)).toBeLessThan(0.05);
  });

  it('lets the gold crane visit once per loop and be gone at the seam', () => {
    expect(GOLD_INDEX).toBe(CRANE_COUNT - 1);
    expect(goldPresence(0)).toBeGreaterThan(0.5);
    expect(goldPresence(0)).toBeLessThan(1);
    expect(goldPresence(14)).toBe(1);
    expect(goldPresence(29)).toBe(0);
    expect(goldPresence(LOOP + 14)).toBeCloseTo(goldPresence(14), 9);
    for (let t = 0; t < LOOP; t += 0.25) {
      const p = goldPresence(t);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      for (const v of Object.values(cranePose(GOLD_INDEX, t, 0)))
        expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('flies the gold crane in front of the flock while it leads', () => {
    expect(cranePose(GOLD_INDEX, 14, 0).z).toBeGreaterThan(1);
  });

  it('opens the V a little while the gold crane leads', () => {
    expect(Math.abs(cranePose(1, 14, 0).x)).toBeGreaterThan(
      Math.abs(formationSlot(1).x) * 1.1,
    );
  });

  it('shapes ribbons to taper from the crane to the tail', () => {
    expect(ribbonHalfWidth(0)).toBeGreaterThan(ribbonHalfWidth(10));
    expect(ribbonHalfWidth(TRAIL_POINTS - 1)).toBe(0);
    expect(ribbonStrength(0)).toBe(1);
    expect(ribbonStrength(TRAIL_POINTS - 1)).toBe(0);
  });
});
