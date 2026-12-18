import { describe, expect, it } from 'vitest';
import { ASTRONOMICAL_UNIT_KM } from '../engine/src/index.js';
import {
  AU_SCALE,
  MIN_APPARENT_RADIUS_RAD,
  SATELLITE_MIN_CLEARANCE,
  displayOffset,
  displayRadius,
  kmToScene,
  sceneToKm,
  vectorToScene,
} from '../src/simulation/layout';

describe('kmToScene', () => {
  it('bildet 1 AU auf AU_SCALE ab', () => {
    expect(kmToScene(ASTRONOMICAL_UNIT_KM)).toBeCloseTo(AU_SCALE, 9);
  });
});

describe('displayRadius', () => {
  const sun = { visualRadius: 2.5, radiusKm: 695700 };
  const earth = { visualRadius: 0.42, radiusKm: 6371.01 };
  const farAway = 1e6;

  it('liefert im gestreckten Modus immer den Darstellungsradius', () => {
    expect(displayRadius(earth, true, farAway)).toBe(0.42);
  });

  it('liefert im maßstäblichen Modus den Katalogradius, wenn er groß genug ist', () => {
    expect(displayRadius(sun, false, 100)).toBeCloseTo(kmToScene(695700), 12);
  });

  it('hebt kleine Körper auf den Mindestwinkel an', () => {
    const distance = 100;
    expect(displayRadius(earth, false, distance)).toBeCloseTo(distance * MIN_APPARENT_RADIUS_RAD, 12);
  });

  it('fällt ohne Katalogradius auf den Darstellungsradius zurück', () => {
    expect(displayRadius({ visualRadius: 0.05 }, false, 100)).toBe(0.05);
  });

  it('hält die Sonne größer als Erde und Mond, auch wenn der Mindestwinkel greift', () => {
    const moon = { visualRadius: 0.12, radiusKm: 1737.4 };
    const sceneDistance = 100;
    const sunR = displayRadius(sun, false, sceneDistance);
    expect(sunR).toBeGreaterThan(displayRadius(earth, false, sceneDistance));
    expect(sunR).toBeGreaterThan(displayRadius(moon, false, sceneDistance));
  });
});

describe('sceneToKm', () => {
  it('kehrt die Abbildung ohne Parent-Radius exakt um', () => {
    const km = { x: 1.2e8, y: -3.4e7, z: 5.6e6 };
    const back = sceneToKm(displayOffset(km));
    expect(back.x).toBeCloseTo(km.x, 3);
    expect(back.y).toBeCloseTo(km.y, 3);
    expect(back.z).toBeCloseTo(km.z, 3);
  });

  it('liefert ASTRONOMICAL_UNIT_KM auf der Ekliptik-Y-Achse für 1 AU', () => {
    const p = sceneToKm({ x: 0, y: 0, z: -AU_SCALE });
    expect(p.y).toBeCloseTo(ASTRONOMICAL_UNIT_KM, 3);
  });
});

describe('vectorToScene', () => {
  it('bildet Ekliptik-Vektoren auf dieselben Achsen wie displayOffset ab', () => {
    const v = { x: 3, y: -5, z: 7 };
    const scale = kmToScene(1);
    const offset = displayOffset(v);
    const direction = vectorToScene(v);
    expect(direction.x * scale).toBeCloseTo(offset.x, 12);
    expect(direction.y * scale).toBeCloseTo(offset.y, 12);
    expect(direction.z * scale).toBeCloseTo(offset.z, 12);
  });
});

describe('displayOffset', () => {
  it('bildet die Ekliptik-Z-Achse auf three.js-Y ab', () => {
    const o = displayOffset({ x: 0, y: 0, z: ASTRONOMICAL_UNIT_KM });
    expect(o.x).toBeCloseTo(0, 9);
    expect(o.y).toBeCloseTo(AU_SCALE, 9);
    expect(o.z).toBeCloseTo(0, 9);
  });

  it('bildet die Ekliptik-Y-Achse auf negatives three.js-Z ab', () => {
    const o = displayOffset({ x: 0, y: ASTRONOMICAL_UNIT_KM, z: 0 });
    expect(o.z).toBeCloseTo(-AU_SCALE, 9);
  });

  it('behält bei Monden die Richtung bei und hält Mindestabstand zum Planeten', () => {
    const rel = { x: 384400, y: 0, z: 0 };
    const o = displayOffset(rel, 0.42);
    expect(o.y).toBeCloseTo(0, 9);
    expect(o.z).toBeCloseTo(0, 9);
    expect(o.x).toBeGreaterThan(0.42 * SATELLITE_MIN_CLEARANCE);
  });

  it('erhält die Abstandsreihenfolge der Monde', () => {
    const near = Math.hypot(...Object.values(displayOffset({ x: 100000, y: 0, z: 0 }, 1)));
    const far = Math.hypot(...Object.values(displayOffset({ x: 400000, y: 0, z: 0 }, 1)));
    expect(far).toBeGreaterThan(near);
  });

  it('liefert Null bei Abstand 0', () => {
    expect(displayOffset({ x: 0, y: 0, z: 0 }, 1)).toEqual({ x: 0, y: 0, z: 0 });
  });
});
