import { describe, expect, it } from 'vitest';
import { Trail, TRAIL_MAX_ALPHA, trailAlpha } from '../src/simulation/trail';

function points(trail: Trail): number[][] {
  const out = new Float32Array(3 * trail.capacity);
  const n = trail.copyTo(out);
  return Array.from({ length: n }, (_, i) => [out[3 * i]!, out[3 * i + 1]!, out[3 * i + 2]!]);
}

describe('Trail', () => {
  it('nimmt Punkte nur im Mindestabstand auf', () => {
    const t = new Trail(4, 10);
    expect(t.record(0, 1, 0, 0)).toBe(true);
    expect(t.record(5, 2, 0, 0)).toBe(false);
    expect(t.record(10, 3, 0, 0)).toBe(true);
    expect(points(t)).toEqual([[1, 0, 0], [3, 0, 0]]);
  });

  it('überschreibt als Ringpuffer die ältesten Punkte und behält die Reihenfolge', () => {
    const t = new Trail(3, 1);
    for (let i = 0; i < 5; i++) t.record(i, i, 0, 0);
    expect(t.count).toBe(3);
    expect(points(t).map((p) => p[0])).toEqual([2, 3, 4]);
  });

  it('wird durch clear geleert und nimmt danach sofort wieder auf', () => {
    const t = new Trail(3, 100);
    t.record(0, 1, 1, 1);
    t.clear();
    expect(t.count).toBe(0);
    expect(t.record(0, 2, 2, 2)).toBe(true);
  });

  it('lehnt ungültige Parameter ab', () => {
    expect(() => new Trail(1, 1)).toThrow(RangeError);
    expect(() => new Trail(4, 0)).toThrow(RangeError);
  });
});

describe('trailAlpha', () => {
  const period = 1000;

  it('ist bei Alter 0 voll deckend', () => {
    expect(trailAlpha(0, period)).toBe(TRAIL_MAX_ALPHA);
  });

  it('ist nach einem halben Umlauf die Hälfte', () => {
    expect(trailAlpha(period / 2, period)).toBeCloseTo(TRAIL_MAX_ALPHA / 2);
  });

  it('ist ab einer Umlaufzeit null', () => {
    expect(trailAlpha(period, period)).toBe(0);
    expect(trailAlpha(2 * period, period)).toBe(0);
  });

  it('fällt monoton', () => {
    const values = [0, 0.1, 0.3, 0.6, 0.9, 1].map((f) => trailAlpha(f * period, period));
    for (let i = 1; i < values.length; i++) expect(values[i]!).toBeLessThanOrEqual(values[i - 1]!);
  });
});
