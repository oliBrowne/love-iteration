import { describe, expect, it } from 'vitest';
import { gridFor, renderField } from '../../ascii/field';
import {
  whistlePuff,
  PERIOD,
  PUFFS,
  STILL_TIME,
  TRAIN_LENGTH,
  ZOOM,
  cloudCover,
  headX,
  puffAt,
  running,
  shootingStar,
  windowState,
} from './nightTrain';
import { nightTrainField } from './nightTrainField';

describe('night train timeline', () => {
  it('keeps the whole train off screen at both ends of the loop', () => {
    expect(headX(0)).toBeLessThan(-1);
    expect(headX(PERIOD - 0.01) - TRAIN_LENGTH * ZOOM).toBeGreaterThan(0.95);
    expect(headX(PERIOD)).toBeCloseTo(headX(0));
    expect(running(0)).toBe(0);
    expect(running(PERIOD - 0.1)).toBeLessThan(0.01);
    expect(running(18)).toBe(1);
  });
  it('rolls steadily forward', () => {
    for (let t = 4; t < 33; t += 1)
      expect(headX(t + 1)).toBeGreaterThan(headX(t));
  });
  it('clears the clouds while the train crosses', () => {
    expect(cloudCover(STILL_TIME)).toBe(0);
    expect(cloudCover(0)).toBeGreaterThan(0.5);
    expect(cloudCover(PERIOD)).toBeCloseTo(cloudCover(0));
  });
  it('shows the train at a good place in the still', () => {
    expect(headX(STILL_TIME)).toBeGreaterThan(0.2);
    expect(headX(STILL_TIME)).toBeLessThan(0.7);
  });
  it('sends smoke only from the running train, and loops without a seam', () => {
    for (let i = 0; i < PUFFS; i++) {
      // Early in the loop any smoke left is far off to the right, out of frame.
      const early = puffAt(i, 1);
      expect(early.alpha === 0 || early.x > 1.5).toBe(true);
      expect(puffAt(i, 3 + PERIOD).x).toBeCloseTo(puffAt(i, 3).x);
      expect(puffAt(i, 20 + PERIOD).alpha).toBeCloseTo(puffAt(i, 20).alpha);
    }
    let seen = 0;
    for (let i = 0; i < PUFFS; i++) seen += puffAt(i, 18).alpha;
    expect(seen).toBeGreaterThan(1);
  });
  it('blows the whistle once: steam only shortly after the call', () => {
    expect(whistlePuff(0, 5).alpha).toBe(0);
    expect(whistlePuff(0, 13.2).alpha).toBeGreaterThan(0.3);
    expect(whistlePuff(0, 20).alpha).toBe(0);
    expect(whistlePuff(0, 13.2 + PERIOD).alpha).toBeCloseTo(
      whistlePuff(0, 13.2).alpha,
    );
  });

  it('gives windows a mix of lit, dim and rose', () => {
    let rose = 0;
    let dim = 0;
    for (let car = 0; car < 4; car++)
      for (let win = 0; win < 3; win++) {
        const w = windowState(car, win);
        if (w.rose) rose++;
        if (w.lit < 0.5) dim++;
        expect(w.lit).toBeGreaterThan(0);
        expect(w.lit).toBeLessThanOrEqual(1);
      }
    expect(rose).toBe(1);
    expect(dim).toBeLessThan(6);
  });
  it('drops a shooting star only late in the loop', () => {
    expect(shootingStar(5).fade).toBe(0);
    expect(shootingStar(27.7).fade).toBeGreaterThan(0.9);
    expect(shootingStar(Number.NaN).fade).toBe(0);
  });
});

describe('night train field', () => {
  it('returns finite, in-range samples at any aspect', () => {
    for (const t of [0, 7, STILL_TIME, 27.7, PERIOD - 0.1, -3, Number.NaN]) {
      for (const aspect of [0.55, 1, 1.8]) {
        for (let i = 0; i < 48; i++) {
          const x = (i % 8) / 8 + 0.02;
          const y = Math.floor(i / 8) / 6 + 0.03;
          const sample = nightTrainField(x, y, t, aspect);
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
    const a = renderField(nightTrainField, gridFor(320, 400), 9);
    const b = renderField(nightTrainField, gridFor(320, 400), 9 + PERIOD);
    expect(b).toEqual(a);
  });
  it('moves: the train is in a different place a few seconds later', () => {
    const a = renderField(nightTrainField, gridFor(320, 400), 12);
    const b = renderField(nightTrainField, gridFor(320, 400), 15);
    expect(b).not.toEqual(a);
  });
  it('lights windows in the still', () => {
    const cells = renderField(nightTrainField, gridFor(1000, 600), STILL_TIME);
    const warm = cells.filter((c) => c.r > 200 && c.g > 150 && c.b < 170);
    expect(warm.length).toBeGreaterThan(20);
  });
});
