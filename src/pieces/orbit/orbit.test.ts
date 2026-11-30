import { describe, expect, it } from 'vitest';
import {
  FLARE_AT,
  LOOP,
  SPARK_COUNT,
  TRAIL_SAMPLES,
  closenessAt,
  flareAt,
  makeMotes,
  motePosition,
  orbitAngle,
  ringAt,
  separationAt,
  sparkAt,
  starPosition,
  trailPoint,
} from './orbit';

describe('orbit timeline', () => {
  it('turns a whole number of times per loop and keeps increasing', () => {
    expect(orbitAngle(LOOP) - orbitAngle(0)).toBeCloseTo(Math.PI * 8, 6);
    let last = orbitAngle(0);
    for (let t = 0.5; t < LOOP * 2; t += 0.5) {
      const now = orbitAngle(t);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
  });

  it('loops without a seam', () => {
    for (const t of [0, 5.2, 19.5, 31]) {
      for (const which of ['a', 'b'] as const) {
        const a = starPosition(which, t);
        const b = starPosition(which, t + LOOP);
        expect(a.x).toBeCloseTo(b.x, 6);
        expect(a.y).toBeCloseTo(b.y, 6);
        expect(a.z).toBeCloseTo(b.z, 6);
      }
    }
  });

  it('draws the stars close and fast for the flare, apart at rest', () => {
    expect(closenessAt(2)).toBe(0);
    expect(closenessAt(FLARE_AT)).toBe(1);
    expect(separationAt(FLARE_AT)).toBeLessThan(separationAt(2));
    const rate = (t: number) => orbitAngle(t + 1) - orbitAngle(t);
    expect(rate(FLARE_AT)).toBeGreaterThan(rate(2) * 2);
    expect(flareAt(FLARE_AT)).toBeCloseTo(1, 6);
    expect(flareAt(2)).toBeLessThan(0.001);
  });

  it('keeps the two stars on opposite sides of the pair', () => {
    const a = starPosition('a', 7);
    const b = starPosition('b', 7);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.5);
  });

  it('gives a trail that fades from the star and starts at it', () => {
    const head = trailPoint('a', 12, 0);
    const star = starPosition('a', 12);
    expect(head.x).toBeCloseTo(star.x, 6);
    expect(head.fade).toBe(1);
    expect(trailPoint('a', 12, TRAIL_SAMPLES - 1).fade).toBe(0);
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      expect(Number.isFinite(trailPoint('b', 3, i).x)).toBe(true);
    }
  });

  it('throws sparks only after the flare, and rings out afterwards', () => {
    const lit = (t: number) =>
      Array.from({ length: SPARK_COUNT }, (_, i) => sparkAt(i, t)).filter(
        (s) => s.alpha > 0,
      ).length;
    expect(lit(3)).toBe(0);
    expect(lit(FLARE_AT + 1)).toBeGreaterThan(SPARK_COUNT / 2);
    expect(lit(FLARE_AT + 12)).toBe(0);
    expect(ringAt(3).alpha).toBe(0);
    expect(ringAt(FLARE_AT + 1.5).alpha).toBeGreaterThan(0);
  });

  it('keeps the dust circling smoothly across the loop', () => {
    const motes = makeMotes();
    expect(makeMotes()).toEqual(motes);
    for (const m of motes) {
      const a = motePosition(m, 4);
      const b = motePosition(m, 4 + LOOP);
      expect(a.x).toBeCloseTo(b.x, 6);
      expect(a.z).toBeCloseTo(b.z, 6);
    }
  });
});
