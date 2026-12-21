import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../src/astronomy/CelestialBodyCatalog.js';
import {
  angleBetweenRad,
  primeMeridianAngleRad,
  rotationAxisEcliptic,
  rotationNodeEcliptic,
  spinAngleRad,
  spinAxisEcliptic,
} from '../../src/astronomy/BodyRotation.js';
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

describe('spinAxisEcliptic', () => {
  it('kehrt die Achse bei rückläufiger Rotation um', () => {
    const prograde: BodyRotation = { periodHours: 24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' };
    const retrograde: BodyRotation = { ...prograde, periodHours: -24 };
    expect(spinAxisEcliptic(prograde).z).toBeCloseTo(Math.cos(OBLIQUITY_RAD), 9);
    expect(spinAxisEcliptic(retrograde).z).toBeCloseTo(-Math.cos(OBLIQUITY_RAD), 9);
  });
});

describe('angleBetweenRad', () => {
  it('liefert den Winkel zwischen zwei Richtungen', () => {
    expect(angleBetweenRad({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })).toBeCloseTo(Math.PI / 2, 12);
    expect(angleBetweenRad({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 })).toBeCloseTo(Math.PI, 12);
    expect(angleBetweenRad({ x: 0, y: 0, z: 2 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(0, 12);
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

describe('rotationNodeEcliptic', () => {
  it('liefert Einheitsvektoren senkrecht zur Polrichtung', () => {
    const rotation = DEFAULT_CATALOG.get('399')!.rotation!;
    const node = rotationNodeEcliptic(rotation);
    const axis = rotationAxisEcliptic(rotation);
    expect(Math.hypot(node.x, node.y, node.z)).toBeCloseTo(1, 12);
    expect(node.x * axis.x + node.y * axis.y + node.z * axis.z).toBeCloseTo(0, 12);
  });
});

describe('primeMeridianAngleRad', () => {
  it('ergibt bei J2000.0 den Meridian-Offset W₀ (Erde: 190,147°)', () => {
    const earth = DEFAULT_CATALOG.get('399')!.rotation!;
    expect(primeMeridianAngleRad(earth, epoch(0))).toBeCloseTo((190.147 * Math.PI) / 180, 9);
  });

  it('addiert ohne W₀ nur die Eigenrotation', () => {
    const rotation: BodyRotation = { periodHours: 24, poleRaDeg: 0, poleDecDeg: 90, source: 'Test' };
    expect(primeMeridianAngleRad(rotation, epoch(6 * HOUR))).toBeCloseTo(Math.PI / 2, 9);
  });

  it('liegt im Bereich 0 bis 2π', () => {
    const earth = DEFAULT_CATALOG.get('399')!.rotation!;
    for (const t of [-1e9, 0, 3e8, 7.3e9]) {
      const w = primeMeridianAngleRad(earth, epoch(t));
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThan(2 * Math.PI);
    }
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
    expect(DEFAULT_CATALOG.get('505')!.rotation).toBeUndefined();
    expect('rotation' in DEFAULT_CATALOG.get('505')!).toBe(false);
  });
});
