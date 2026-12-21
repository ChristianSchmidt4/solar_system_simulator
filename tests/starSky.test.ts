import { describe, expect, it } from 'vitest';
import {
  celestialAxesScene,
  constellationDirection,
  equatorialDirectionScene,
  starBrightness,
  starPointSize,
} from '../src/simulation/sky';

describe('equatorialDirectionScene', () => {
  it('zeigt bei Rektaszension 0 und Deklination 0 auf den Frühlingspunkt', () => {
    const { equinox } = celestialAxesScene();
    const d = equatorialDirectionScene(0, 0);
    expect(d.x).toBeCloseTo(equinox.x, 12);
    expect(d.y).toBeCloseTo(equinox.y, 12);
    expect(d.z).toBeCloseTo(equinox.z, 12);
  });

  it('zeigt bei Deklination +90° auf den Himmelsnordpol', () => {
    const { pole } = celestialAxesScene();
    const d = equatorialDirectionScene(123, 90);
    expect(d.x).toBeCloseTo(pole.x, 12);
    expect(d.y).toBeCloseTo(pole.y, 12);
    expect(d.z).toBeCloseTo(pole.z, 12);
  });

  it('liefert Einheitsvektoren', () => {
    for (const [ra, dec] of [
      [0, 0],
      [45.5, -23.4],
      [-170, 77],
      [300, 12.25],
    ]) {
      const d = equatorialDirectionScene(ra, dec);
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 12);
    }
  });
});

describe('starPointSize und starBrightness', () => {
  it('werden mit abnehmender Helligkeit kleiner beziehungsweise schwächer', () => {
    expect(starPointSize(-1.5)).toBeGreaterThan(starPointSize(0));
    expect(starPointSize(0)).toBeGreaterThan(starPointSize(3));
    expect(starBrightness(0)).toBeGreaterThanOrEqual(starBrightness(3));
    expect(starBrightness(3)).toBeGreaterThan(starBrightness(7));
  });

  it('bleiben in ihren Grenzen', () => {
    for (const mag of [-27, -1.46, 0, 6.5, 12]) {
      expect(starPointSize(mag)).toBeGreaterThanOrEqual(2);
      expect(starPointSize(mag)).toBeLessThanOrEqual(7);
      expect(starBrightness(mag)).toBeGreaterThanOrEqual(0.35);
      expect(starBrightness(mag)).toBeLessThanOrEqual(0.9);
    }
  });
});

describe('constellationDirection', () => {
  it('liegt symmetrisch um zwei Punkte in deren Mitte', () => {
    const d = constellationDirection([[[-10, 0], [10, 0]]]);
    const center = equatorialDirectionScene(0, 0);
    expect(d.x).toBeCloseTo(center.x, 12);
    expect(d.y).toBeCloseTo(center.y, 12);
    expect(d.z).toBeCloseTo(center.z, 12);
  });

  it('liefert einen Einheitsvektor', () => {
    const d = constellationDirection([[[30, 10], [40, 20]], [[-60, -5], [-50, 3]]]);
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 12);
  });
});
