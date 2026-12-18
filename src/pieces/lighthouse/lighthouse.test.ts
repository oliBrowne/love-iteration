import { describe, expect, it } from 'vitest';
import { gridFor, renderField } from '../../ascii/field';
import {
  PERIOD,
  STILL_TIME,
  answerAt,
  beamCover,
  beamTargetX,
  boatLight,
  boatVisible,
  boatX,
  gullFlight,
  nightAt,
  SWEEP_SECONDS,
  HORIZON,
} from './lighthouse';
import { lighthouseField } from './lighthouseField';

describe('lighthouse timeline', () => {
  it('sends gulls across late in the loop and clears them at the seam', () => {
    expect(gullFlight(5).visible).toBe(0);
    expect(gullFlight(PERIOD - 0.5).visible).toBe(0);
    expect(gullFlight(31).visible).toBe(1);
    expect(gullFlight(34).x).toBeLessThan(gullFlight(28).x);
    expect(gullFlight(Number.NaN).visible).toBe(0);
  });
  it('has a sweep that divides the loop, so the beam has no seam', () => {
    expect(PERIOD % SWEEP_SECONDS).toBe(0);
    expect(beamTargetX(PERIOD + 2)).toBeCloseTo(beamTargetX(2));
    expect(nightAt(PERIOD)).toBeCloseTo(nightAt(0));
  });
  it('fades the boat in and out at the loop edges', () => {
    expect(boatVisible(0)).toBe(0);
    expect(boatVisible(PERIOD)).toBe(0);
    expect(boatVisible(18)).toBe(1);
    expect(boatX(30)).toBeLessThan(boatX(5));
  });
  it('lights the boat when the beam is on it, and not when it is far away', () => {
    expect(boatLight(STILL_TIME)).toBeGreaterThan(0.8);
    expect(answerAt(STILL_TIME)).toBeGreaterThan(0);
    let max = 0;
    for (let t = 0; t < PERIOD; t += 0.1) max = Math.max(max, boatLight(t));
    expect(max).toBeLessThanOrEqual(1);
    let dark = 1;
    for (let t = 0; t < PERIOD; t += 0.1) dark = Math.min(dark, boatLight(t));
    expect(dark).toBe(0);
  });
  it('covers the sea at the target and not the opposite side', () => {
    expect(beamCover(0.2, HORIZON - 0.01, 0.2)).toBeGreaterThan(0.2);
    expect(beamCover(-0.4, 0.8, 0.2)).toBe(0);
  });
});

describe('lighthouse field', () => {
  it('returns finite, in-range samples at any aspect', () => {
    for (const t of [0, 6, STILL_TIME, 25, PERIOD - 0.1, -3, Number.NaN]) {
      for (const aspect of [0.55, 1, 1.8]) {
        for (let i = 0; i < 48; i++) {
          const x = (i % 8) / 8 + 0.02;
          const y = Math.floor(i / 8) / 6 + 0.03;
          const sample = lighthouseField(x, y, t, aspect);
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
    const a = renderField(lighthouseField, gridFor(320, 400), 3);
    const b = renderField(lighthouseField, gridFor(320, 400), 3 + PERIOD);
    expect(b).toEqual(a);
  });
  it('moves: the beam on the left differs from the beam on the right', () => {
    const a = renderField(lighthouseField, gridFor(320, 400), 1);
    const b = renderField(lighthouseField, gridFor(320, 400), 2.9);
    expect(b).not.toEqual(a);
  });
});
