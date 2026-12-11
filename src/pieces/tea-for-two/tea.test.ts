import { describe, expect, it } from 'vitest';
import { gridFor, renderField } from '../../ascii/field';
import {
  PERIOD,
  STILL_TIME,
  ellipseCover,
  heartAt,
  heartShape,
  leanAt,
  strandX,
  track,
} from './tea';
import { teaField } from './teaField';

describe('tea timeline', () => {
  it('eases between keys and wraps', () => {
    const keys = [
      [0, 0],
      [10, 1],
      [PERIOD, 0],
    ] as const;
    expect(track(keys, 5)).toBeCloseTo(0.5);
    expect(track(keys, PERIOD)).toBe(track(keys, 0));
    expect(track(keys, Number.NaN)).toBe(0);
  });
  it('leans together, holds, then parts with no jump at the loop', () => {
    expect(leanAt(2)).toBe(0);
    expect(leanAt(19)).toBe(1);
    expect(leanAt(30)).toBe(0);
    expect(leanAt(PERIOD)).toBeCloseTo(leanAt(0));
    expect(leanAt(-PERIOD)).toBeCloseTo(leanAt(0));
  });
  it('shows the heart only while the curls are joined', () => {
    expect(heartAt(5)).toBe(0);
    expect(heartAt(19)).toBe(1);
    expect(heartAt(STILL_TIME)).toBeGreaterThan(0.9);
    expect(heartAt(30)).toBe(0);
  });
  it('brings the two columns to the same place when joined', () => {
    const apart = Math.abs(
      strandX(-1, 0, 0.6, 0, 0) - strandX(1, 0, 0.6, 0, 0),
    );
    const joined = Math.abs(
      strandX(-1, 0, 0.6, 0, 1) - strandX(1, 0, 0.6, 0, 1),
    );
    expect(apart).toBeGreaterThan(0.2);
    expect(joined).toBeLessThan(0.1);
  });
  it('knows the inside of a heart and an ellipse', () => {
    expect(heartShape(0, 0.2)).toBeLessThan(0);
    expect(heartShape(2, 2)).toBeGreaterThan(0);
    expect(ellipseCover(0, 0, 1, 1)).toBe(1);
    expect(ellipseCover(2, 0, 1, 1)).toBe(0);
  });
});

describe('teaField', () => {
  it('gives finite, in-range samples at every phase and aspect', () => {
    for (const t of [0, 5, 12, 17, STILL_TIME, 25, 31.9]) {
      for (const aspect of [0.55, 1, 1.8]) {
        for (let i = 0; i < 40; i++) {
          const x = (i % 8) / 8 + 0.02;
          const y = Math.floor(i / 8) / 5 + 0.03;
          const sample = teaField(x, y, t, aspect);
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
    const a = renderField(teaField, gridFor(320, 400), 3);
    const b = renderField(teaField, gridFor(320, 400), 3 + PERIOD);
    expect(b).toEqual(a);
  });
  it('moves: the steam joined looks different from apart', () => {
    const a = renderField(teaField, gridFor(320, 400), 4);
    const b = renderField(teaField, gridFor(320, 400), STILL_TIME);
    expect(b).not.toEqual(a);
  });
});
