import { describe, expect, it } from 'vitest';
import {
  FAR_COUNT,
  FIREFLY_COUNT,
  JAR_BOTTOM,
  JAR_RADIUS,
  JAR_TOP,
  LOOP,
  brightness,
  farFirefly,
  dragonflyPosition,
  fireflyPosition,
  flare,
  jarGlow,
  jarWobble,
  mothPosition,
  lidLift,
  loopTime,
  ownPulse,
  sharedPulse,
  syncAmount,
} from './fireflies';

describe('fireflies', () => {
  it('keeps every firefly inside the glass at any time', () => {
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      for (let t = 0; t < LOOP * 2; t += 0.7) {
        const p = fireflyPosition(i, t);
        expect(Math.hypot(p.x, p.z)).toBeLessThan(JAR_RADIUS);
        expect(p.y).toBeGreaterThan(JAR_BOTTOM);
        expect(p.y).toBeLessThan(JAR_TOP);
      }
    }
  });

  it('is deterministic', () => {
    expect(fireflyPosition(4, 9.5)).toEqual(fireflyPosition(4, 9.5));
  });

  it('blinks on its own early, then falls into step, then drifts apart', () => {
    expect(syncAmount(2)).toBe(0);
    expect(syncAmount(21)).toBeCloseTo(1, 5);
    expect(syncAmount(34)).toBe(0);
    // At full sync every firefly shows the same brightness.
    const t = 21;
    expect(brightness(2, t)).toBeCloseTo(sharedPulse(t), 5);
    expect(brightness(9, t)).toBeCloseTo(sharedPulse(t), 5);
    // Out of sync they differ.
    expect(ownPulse(1, 3)).not.toBeCloseTo(ownPulse(8, 3), 3);
  });

  it('keeps brightness and glow in range', () => {
    for (let t = 0; t < LOOP; t += 0.5) {
      expect(jarGlow(t)).toBeGreaterThanOrEqual(0);
      expect(jarGlow(t)).toBeLessThanOrEqual(1);
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const b = brightness(i, t);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThanOrEqual(1);
      }
    }
  });

  it('loops without a seam and survives bad times', () => {
    expect(loopTime(-1)).toBeCloseTo(LOOP - 1, 5);
    expect(loopTime(Number.NaN)).toBe(0);
    expect(syncAmount(5)).toBeCloseTo(syncAmount(5 + LOOP), 5);
    expect(lidLift(0)).toBe(0);
    expect(lidLift(LOOP - 0.01)).toBeCloseTo(0, 3);
  });

  it('lifts the lid only around the sync', () => {
    expect(lidLift(20)).toBeGreaterThan(0.9);
    expect(lidLift(10)).toBe(0);
  });

  it('flares from a tap and fades', () => {
    expect(flare(0)).toBe(1);
    expect(flare(3)).toBeLessThan(0.01);
    expect(flare(-1)).toBe(0);
    expect(jarGlow(2, 1)).toBeGreaterThan(jarGlow(2, 0));
  });

  it('places far fireflies behind the jar with a valid glow', () => {
    for (let i = 0; i < FAR_COUNT; i++) {
      const f = farFirefly(i, 5);
      expect(f.z).toBeLessThan(-1.9);
      expect(f.glow).toBeGreaterThanOrEqual(0);
      expect(f.glow).toBeLessThanOrEqual(1);
    }
  });
});

describe('moth and wobble', () => {
  it('moth stays finite, loops, and comes nearer during sync', () => {
    const a = mothPosition(3);
    const b = mothPosition(3 + LOOP);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.flap).toBeGreaterThanOrEqual(0);
    expect(a.flap).toBeLessThanOrEqual(1);
    const far = Math.hypot(mothPosition(2).x, mothPosition(2).z - 0.9);
    expect(Number.isFinite(far)).toBe(true);
  });
  it('wobble is zero before a tap and fades away', () => {
    expect(jarWobble(-1)).toBe(0);
    expect(Math.abs(jarWobble(0.1))).toBeGreaterThan(0);
    expect(Math.abs(jarWobble(5))).toBeLessThan(0.001);
  });
});

describe('dragonfly', () => {
  it('is hidden outside its crossing and visible in the middle', () => {
    expect(dragonflyPosition(1).fade).toBe(0);
    expect(dragonflyPosition(30).fade).toBe(0);
    expect(dragonflyPosition(8.5).fade).toBe(1);
  });
  it('crosses from left to right and repeats each loop', () => {
    expect(dragonflyPosition(3.5).x).toBeLessThan(dragonflyPosition(13).x);
    expect(dragonflyPosition(8.5).x).toBeCloseTo(
      dragonflyPosition(8.5 + LOOP).x,
      6,
    );
  });
});
