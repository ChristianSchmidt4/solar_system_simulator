import { describe, expect, it } from 'vitest';
import { DistanceHistory, nearestSampleIndex } from '../src/simulation/distanceHistory';

describe('nearestSampleIndex', () => {
  const samples = [
    { timeMs: 0, distanceKm: 1 },
    { timeMs: 100, distanceKm: 2 },
    { timeMs: 300, distanceKm: 3 },
  ];

  it('liefert -1 bei leerem Verlauf', () => {
    expect(nearestSampleIndex([], 50)).toBe(-1);
  });

  it('trifft einen exakten Zeitpunkt', () => {
    expect(nearestSampleIndex(samples, 100)).toBe(1);
  });

  it('wählt den zeitlich näheren Nachbarn', () => {
    expect(nearestSampleIndex(samples, 140)).toBe(1);
    expect(nearestSampleIndex(samples, 220)).toBe(2);
  });

  it('klemmt außerhalb des Verlaufs auf Anfang und Ende', () => {
    expect(nearestSampleIndex(samples, -50)).toBe(0);
    expect(nearestSampleIndex(samples, 10000)).toBe(2);
  });
});

describe('DistanceHistory', () => {
  it('nimmt Werte in Aufnahmereihenfolge auf', () => {
    const h = new DistanceHistory();
    h.record(1000, 5);
    h.record(2000, 7);
    expect(h.toArray()).toEqual([
      { timeMs: 1000, distanceKm: 5 },
      { timeMs: 2000, distanceKm: 7 },
    ]);
  });

  it('überspringt einen Wert mit identischem Zeitpunkt (z. B. bei Pause)', () => {
    const h = new DistanceHistory();
    expect(h.record(1000, 5)).toBe(true);
    expect(h.record(1000, 6)).toBe(false);
    expect(h.count).toBe(1);
  });

  it('begrenzt die Anzahl der Werte nicht', () => {
    const h = new DistanceHistory();
    for (let i = 0; i < 10000; i++) h.record(i, i);
    expect(h.count).toBe(10000);
    expect(h.toArray()[0]).toEqual({ timeMs: 0, distanceKm: 0 });
  });

  it('leert den Verlauf', () => {
    const h = new DistanceHistory();
    h.record(1, 1);
    h.clear();
    expect(h.count).toBe(0);
  });
});
