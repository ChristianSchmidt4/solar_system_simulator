import { describe, expect, it } from 'vitest';
import { OBSERVER_CLEARANCE, cameraOnObserverLine, initialFocusDistance } from '../src/simulation/observerLine';

const observer = { x: 0, y: 0, z: 0 };
const focus = { x: 10, y: 0, z: 0 };

describe('initialFocusDistance', () => {
  it('liegt Radius plus Abstand vom Beobachter entfernt', () => {
    const distance = initialFocusDistance(observer, focus, 2);
    expect(distance).toBeCloseTo(10 - 2 - OBSERVER_CLEARANCE, 12);
  });
});

describe('cameraOnObserverLine', () => {
  it('liegt auf der Strecke zwischen Beobachter und Fokus', () => {
    const eye = cameraOnObserverLine(observer, focus, 3);
    expect(eye).toEqual({ x: 7, y: 0, z: 0 });
  });

  it('liegt hinter dem Beobachter, wenn der Abstand zum Fokus größer als die Strecke ist', () => {
    const eye = cameraOnObserverLine(observer, focus, 15);
    expect(eye).toEqual({ x: -5, y: 0, z: 0 });
  });

  it('bleibt auf der Linie, egal in welcher Richtung Beobachter und Fokus liegen', () => {
    const other = { x: 3, y: 4, z: 12 };
    const eye = cameraOnObserverLine(observer, other, 5);
    expect(eye).not.toBeNull();
    const toEye = { x: eye!.x - other.x, y: eye!.y - other.y, z: eye!.z - other.z };
    expect(Math.hypot(toEye.x, toEye.y, toEye.z)).toBeCloseTo(5, 12);
    expect(toEye.x * 3 + toEye.y * 4 + toEye.z * 12).toBeCloseTo(-5 * 13, 9);
  });

  it('liefert null, wenn Beobachter und Fokus zusammenfallen', () => {
    expect(cameraOnObserverLine(observer, observer, 1)).toBeNull();
  });
});
