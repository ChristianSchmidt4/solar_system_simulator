import { describe, expect, it } from 'vitest';
import {
  LINE_START_CLEARANCE,
  clampLineOffset,
  eyeOnObserverLine,
  lineOffsetOf,
  observerLineDirection,
  observerLineLength,
  startLineOffset,
  zoomLineOffset,
} from '../src/simulation/observerLine';

const observer = { x: 0, y: 0, z: 0 };
const focus = { x: 10, y: 0, z: 0 };

describe('observerLineDirection', () => {
  it('zeigt vom Fokus zum Beobachter', () => {
    expect(observerLineDirection(observer, focus)).toEqual({ x: -1, y: 0, z: 0 });
  });

  it('liefert null, wenn Beobachter und Fokus zusammenfallen', () => {
    expect(observerLineDirection(observer, observer)).toBeNull();
  });
});

describe('startLineOffset', () => {
  it('liegt Radius plus 1 km vor dem Beobachter zum Fokus hin', () => {
    expect(startLineOffset(2)).toBeCloseTo(-(2 + LINE_START_CLEARANCE), 12);
  });
});

describe('eyeOnObserverLine', () => {
  it('liegt zwischen Beobachter und Fokus bei negativem Versatz', () => {
    const direction = observerLineDirection(observer, focus)!;
    expect(eyeOnObserverLine(observer, direction, -3)).toEqual({ x: 3, y: 0, z: 0 });
  });

  it('liegt hinter dem Beobachter bei positivem Versatz', () => {
    const direction = observerLineDirection(observer, focus)!;
    expect(eyeOnObserverLine(observer, direction, 2)).toEqual({ x: -2, y: 0, z: 0 });
  });
});

describe('lineOffsetOf', () => {
  it('ist die Umkehrung von eyeOnObserverLine', () => {
    const direction = observerLineDirection(observer, focus)!;
    const eye = eyeOnObserverLine(observer, direction, -4.5);
    expect(lineOffsetOf(eye, observer, direction)).toBeCloseTo(-4.5, 12);
  });
});

describe('clampLineOffset', () => {
  const length = observerLineLength(observer, focus);

  it('lässt die Kamera nicht hinter den Fokus fahren', () => {
    expect(clampLineOffset(-15, length, 1000)).toBeCloseTo(-length, 12);
  });

  it('begrenzt den Abstand nach außen auf maxDistance', () => {
    expect(clampLineOffset(500, length, 20)).toBeCloseTo(20 - length, 12);
  });

  it('lässt Werte innerhalb der Grenzen unverändert', () => {
    expect(clampLineOffset(-4, length, 1000)).toBe(-4);
  });
});

describe('zoomLineOffset', () => {
  const length = 10;

  it('verkleinert den Abstand zum Fokus beim Hineinzoomen', () => {
    const before = length + zoomLineOffset(0, length, 0, 1, 1000, 1);
    const after = length + zoomLineOffset(0, length, -100, 1, 1000, 1);
    expect(after).toBeLessThan(before);
  });

  it('vergrößert den Abstand beim Herauszoomen', () => {
    const before = length + zoomLineOffset(0, length, 0, 1, 1000, 1);
    const after = length + zoomLineOffset(0, length, 100, 1, 1000, 1);
    expect(after).toBeGreaterThan(before);
  });

  it('ändert nichts bei deltaY 0', () => {
    expect(zoomLineOffset(-3, length, 0, 1, 1000, 1)).toBe(-3);
  });

  it('kann aus dem Fokus heraus wieder herauszoomen', () => {
    const atFocus = -length;
    const out = zoomLineOffset(atFocus, length, 100, 1, 1000, 1);
    expect(length + out).toBeGreaterThan(0);
  });
});
