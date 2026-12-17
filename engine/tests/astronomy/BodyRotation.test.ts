import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../src/astronomy/CelestialBodyCatalog.js';
import { rotationAxisEcliptic, spinAngleRad } from '../../src/astronomy/BodyRotation.js';
import type { BodyRotation } from '../../src/models/CelestialBody.js';
import type { Epoch } from '../../src/time/Epoch.js';

const OBLIQUITY_RAD = (84381.448 / 3600) * (Math.PI / 180);
const HOUR = 3600;

function epoch(seconds: number): Epoch {
  return { tdbSecondsSinceJ2000: seconds };
}

describe('rotationAxisEcliptic', () => {
  it('liefert Einheitsvektoren', () => {
    const axis = rotationAxisEcliptic({ periodHours: 24, poleRaDeg: 40.6, poleDecDeg: 83.5, source: 'Test' });
    expect(Math.hypot(axis.x, axis.y, axis.z)).toBeCloseTo(1, 12);
  });

  it('kippt den äquatorialen Nordpol um die Ekliptikschiefe', () => {
    const earthPole: BodyRotation = { periodHours: 24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' };
    const axis = rotationAxisEcliptic(earthPole);
    expect(axis.x).toBeCloseTo(0, 12);
    expect(axis.y).toBeCloseTo(Math.sin(OBLIQUITY_RAD), 9);
    expect(axis.z).toBeCloseTo(Math.cos(OBLIQUITY_RAD), 9);
  });

  it('liegt für den Ekliptik-Nordpol (RA 270°, Dec 90° − ε) auf der Ekliptik-Normalen', () => {
    const ecliptic = { periodHours: 24, poleRaDeg: 270, poleDecDeg: 90 - (OBLIQUITY_RAD * 180) / Math.PI, source: 'Test' };
    const axis = rotationAxisEcliptic(ecliptic);
    expect(axis.z).toBeCloseTo(1, 9);
  });
});

describe('spinAngleRad', () => {
  it('ist bei J2000.0 null', () => {
    expect(spinAngleRad({ periodHours: 24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' }, epoch(0))).toBe(0);
  });

  it('schließt nach einer vollen Periode wieder', () => {
    const rotation: BodyRotation = { periodHours: 24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' };
    expect(spinAngleRad(rotation, epoch(24 * HOUR))).toBeCloseTo(0, 9);
    expect(spinAngleRad(rotation, epoch(12 * HOUR))).toBeCloseTo(Math.PI, 9);
  });

  it('läuft bei rückläufiger Rotation rückwärts', () => {
    const retrograde: BodyRotation = { periodHours: -24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' };
    expect(spinAngleRad(retrograde, epoch(6 * HOUR))).toBeCloseTo((3 * Math.PI) / 2, 9);
  });
});

describe('Katalog-Rotation', () => {
  it('hat Rotationsdaten für Sonne, Planeten, Zwergplaneten und Mond', () => {
    for (const id of ['10', '199', '299', '399', '499', '599', '699', '799', '899', '999', '2000001', '301']) {
      const rotation = DEFAULT_CATALOG.get(id)!.rotation;
      expect(rotation, id).toBeDefined();
      expect(Math.abs(rotation!.periodHours)).toBeGreaterThan(0);
      expect(rotation!.poleDecDeg).toBeGreaterThanOrEqual(-90);
      expect(rotation!.poleDecDeg).toBeLessThanOrEqual(90);
      expect(rotation!.source.length).toBeGreaterThan(10);
    }
  });

  it('lässt Rotation für Körper ohne Daten weg', () => {
    expect(DEFAULT_CATALOG.get('401')!.rotation).toBeUndefined();
    expect('rotation' in DEFAULT_CATALOG.get('401')!).toBe(false);
  });
});
