import { describe, expect, it } from 'vitest';
import { gridFor, renderField } from '../../ascii/field';
import {
  FLASH_AT,
  PERIOD,
  STILL_TIME,
  flashAt,
  fogAt,
  heartAt,
  heartShape,
  rainAt,
  track,
} from './rain';
import { rainField } from './rainField';

describe('rain timeline', () => {
  it('eases between keys and wraps', () => {
    const keys = [
      [0, 0],
      [10, 1],
      [32, 0],
    ] as const;
    expect(track(keys, 5)).toBeCloseTo(0.5);
    expect(track(keys, PERIOD)).toBe(track(keys, 0));
    expect(track(keys, Number.NaN)).toBe(0);
  });
  it('loops with no jump', () => {
    for (const f of [rainAt, fogAt, flashAt, heartAt]) {
      expect(f(PERIOD)).toBeCloseTo(f(0));
      expect(f(-PERIOD)).toBeCloseTo(f(0));
    }
  });
  it('builds from drizzle to downpour and eases off', () => {
    expect(rainAt(12)).toBeGreaterThan(rainAt(2));
    expect(rainAt(28)).toBeLessThan(rainAt(12));
  });
  it('flashes only during the downpour', () => {
    expect(flashAt(FLASH_AT + 0.02)).toBeGreaterThan(0.8);
    expect(flashAt(FLASH_AT + 1.5)).toBe(0);
    expect(flashAt(2)).toBe(0);
  });
  it('fogs the glass, then wipes the heart, then clears', () => {
    expect(fogAt(0)).toBe(0);
    expect(fogAt(STILL_TIME)).toBeGreaterThan(0.8);
    expect(heartAt(20)).toBe(0);
    expect(heartAt(STILL_TIME)).toBe(1);
    expect(fogAt(31.9)).toBeLessThan(0.1);
  });
  it('shapes a heart that is solid inside and clear outside', () => {
    expect(heartShape(0, 0.5)).toBe(1);
    expect(heartShape(3, 3)).toBe(0);
    expect(heartShape(0.8, 0.9)).toBeGreaterThan(0);
  });
});

describe('rainField', () => {
  it('gives finite, in-range samples at every phase and aspect', () => {
    for (const t of [0, 5, 10, FLASH_AT + 0.05, 20, STILL_TIME, 31.9]) {
      for (const aspect of [0.55, 1, 1.8]) {
        for (let i = 0; i < 40; i++) {
          const x = (i % 8) / 8 + 0.02;
          const y = Math.floor(i / 8) / 5 + 0.03;
          const sample = rainField(x, y, t, aspect);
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
    const a = renderField(rainField, gridFor(320, 400), 3);
    const b = renderField(rainField, gridFor(320, 400), 3 + PERIOD);
    expect(b).toEqual(a);
  });
  it('moves: rain runs down the glass between frames', () => {
    const a = renderField(rainField, gridFor(320, 400), 11);
    const b = renderField(rainField, gridFor(320, 400), 11.6);
    expect(b).not.toEqual(a);
  });
});
