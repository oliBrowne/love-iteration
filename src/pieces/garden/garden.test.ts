import { describe, expect, it } from 'vitest';
import {
  BUTTERFLY_COUNT,
  FIREFLY_COUNT,
  GUST_AT,
  LOOP,
  PETAL_COUNT,
  bobAt,
  butterflyAt,
  cloudAt,
  fireflyAt,
  gustAt,
  makeFlowers,
  openAt,
  petalAt,
  skyAt,
  swayAt,
  turnAt,
} from './garden';

describe('garden timeline', () => {
  it('turns once per loop and loops without a seam', () => {
    expect(turnAt(LOOP) - turnAt(0)).toBeCloseTo(0, 6);
    for (const t of [0, 7.3, 22, 35.5]) {
      expect(bobAt(t)).toBeCloseTo(bobAt(t + LOOP), 6);
      expect(swayAt(t, 1)).toBeCloseTo(swayAt(t + LOOP, 1), 6);
      for (let i = 0; i < 3; i++) {
        const a = cloudAt(i, t);
        const b = cloudAt(i, t + LOOP);
        expect(a.x).toBeCloseTo(b.x, 6);
        expect(a.z).toBeCloseTo(b.z, 6);
      }
      const x = butterflyAt(1, t);
      const y = butterflyAt(1, t + LOOP);
      expect(x.x).toBeCloseTo(y.x, 6);
      expect(x.flap).toBeCloseTo(y.flap, 6);
    }
  });

  it('moves the sky from day through dusk to night and back, smoothly', () => {
    expect(skyAt(10).night).toBe(0);
    expect(skyAt(36).night).toBe(1);
    expect(skyAt(0).night).toBeCloseTo(skyAt(LOOP).night, 6);
    let last = skyAt(0);
    for (let t = 0.25; t <= LOOP; t += 0.25) {
      const now = skyAt(t);
      expect(Math.abs(now.top[0] - last.top[0])).toBeLessThan(0.15);
      expect(Math.abs(now.night - last.night)).toBeLessThan(0.15);
      last = now;
    }
  });

  it('peaks the wind at the breeze and sways more then', () => {
    expect(gustAt(GUST_AT)).toBeCloseTo(1, 6);
    expect(gustAt(2)).toBeLessThan(0.01);
    expect(Math.abs(swayAt(GUST_AT, 0))).toBeGreaterThan(
      Math.abs(swayAt(2, 0)),
    );
    expect(swayAt(2, 0, 1)).not.toBe(swayAt(2, 0, 0));
  });

  it('opens the flowers one by one, then closes them for the night', () => {
    const flowers = makeFlowers();
    expect(makeFlowers()).toEqual(flowers);
    for (const flower of flowers) {
      expect(openAt(flower, 1)).toBe(0.2);
      expect(openAt(flower, 24)).toBe(1);
      expect(openAt(flower, 39.9)).toBeCloseTo(0.2, 1);
      expect(openAt(flower, 0)).toBeCloseTo(openAt(flower, LOOP), 6);
    }
    const early = flowers.filter((f) => openAt(f, 11) > 0.2).length;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(flowers.length);
  });

  it('lets blossom go only during the breeze', () => {
    const lit = (t: number) =>
      Array.from({ length: PETAL_COUNT }, (_, i) => petalAt(i, t)).filter(
        (p) => p.alpha > 0,
      ).length;
    expect(lit(3)).toBe(0);
    expect(lit(GUST_AT + 1)).toBeGreaterThan(PETAL_COUNT / 3);
    expect(lit(39)).toBe(0);
  });

  it('shows fireflies only at night and butterflies only by day', () => {
    const glow = (t: number) =>
      Math.max(
        ...Array.from(
          { length: FIREFLY_COUNT },
          (_, i) => fireflyAt(i, t).glow,
        ),
      );
    expect(glow(10)).toBe(0);
    expect(glow(34)).toBeGreaterThan(0.3);
    const wings = (t: number) =>
      Math.max(
        ...Array.from(
          { length: BUTTERFLY_COUNT },
          (_, i) => butterflyAt(i, t).alpha,
        ),
      );
    expect(wings(10)).toBe(1);
    expect(wings(34)).toBe(0);
  });
});
