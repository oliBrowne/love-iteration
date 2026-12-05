import { describe, expect, it } from 'vitest';
import { gridFor, renderField } from '../../ascii/field';
import {
  PERIOD,
  STILL_TIME,
  breathAt,
  earsAt,
  ellipseCover,
  stretchAt,
  tailAt,
  track,
} from './cat';
import { catField } from './catField';

describe('cat timeline', () => {
  it('eases between keys and wraps', () => {
    const keys = [
      [0, 0],
      [10, 1],
      [36, 0],
    ] as const;
    expect(track(keys, 5)).toBeCloseTo(0.5);
    expect(track(keys, PERIOD)).toBe(track(keys, 0));
    expect(track(keys, Number.NaN)).toBe(0);
  });
  it('loops with no jump', () => {
    for (const f of [stretchAt, breathAt, tailAt]) {
      expect(f(PERIOD)).toBeCloseTo(f(0));
      expect(f(-PERIOD)).toBeCloseTo(f(0));
    }
  });
  it('sleeps curled up, stretches, then curls up again', () => {
    expect(stretchAt(STILL_TIME)).toBe(0);
    expect(stretchAt(25)).toBe(1);
    expect(stretchAt(35)).toBe(0);
  });
  it('breathes in and out', () => {
    const values = [0, 1, 2, 3].map(breathAt);
    expect(Math.max(...values)).toBeGreaterThan(0.5);
    expect(Math.min(...values)).toBeLessThan(-0.5);
  });
  it('flicks an ear only now and then', () => {
    expect(earsAt(14.2)[1]).toBeGreaterThan(0.5);
    expect(earsAt(17.25)[0]).toBeGreaterThan(0.5);
    expect(earsAt(5)).toEqual([0, 0]);
  });
  it('covers an ellipse inside and not outside', () => {
    expect(ellipseCover(0, 0, 1, 1)).toBe(1);
    expect(ellipseCover(2, 0, 1, 1)).toBe(0);
  });
});

describe('catField', () => {
  it('gives finite, in-range samples at every phase and aspect', () => {
    for (const t of [0, 5, 14.2, 20, 25, STILL_TIME, 33, 35.9]) {
      for (const aspect of [0.55, 1, 1.8]) {
        for (let i = 0; i < 40; i++) {
          const x = (i % 8) / 8 + 0.02;
          const y = Math.floor(i / 8) / 5 + 0.03;
          const sample = catField(x, y, t, aspect);
          expect(sample.brightness).toBeGreaterThanOrEqual(0);
          expect(sample.brightness).toBeLessThanOrEqual(1);
          for (const c of [sample.r, sample.g, sample.b]) {
            expect(Number.isFinite(c)).toBe(true);
          }
        }
      }
    }
  });
  it('loops seamlessly', () => {
    const a = renderField(catField, gridFor(320, 400), 3);
    const b = renderField(catField, gridFor(320, 400), 3 + PERIOD);
    expect(b).toEqual(a);
  });
  it('moves: the stretch changes the picture', () => {
    const a = renderField(catField, gridFor(320, 400), 5);
    const b = renderField(catField, gridFor(320, 400), 24);
    expect(b).not.toEqual(a);
  });
});
