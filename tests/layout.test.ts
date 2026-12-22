import { describe, expect, it } from 'vitest';
import { ASTRONOMICAL_UNIT_KM } from '../engine/src/index.js';
import {
  AU_SCALE,
  CAMERA_NEAR_KM,
  DISPLAY_SCALE_MAX,
  DISPLAY_SCALE_MIN,
  OBSERVER_NEAR_RADII,
  cameraNearScene,
  displayOffset,
  displayRadius,
  kmToScene,
  scaleFromSliderExponent,
  sceneToKm,
  sliderExponentFromScale,
  snapScaleExponent,
  vectorToScene,
} from '../src/simulation/layout';

describe('kmToScene', () => {
  it('bildet 1 AU auf AU_SCALE ab', () => {
    expect(kmToScene(ASTRONOMICAL_UNIT_KM)).toBeCloseTo(AU_SCALE, 9);
  });
});

describe('cameraNearScene', () => {
  it('liegt ohne Beobachter bei 100.000 km', () => {
    expect(cameraNearScene(null)).toBeCloseTo(kmToScene(CAMERA_NEAR_KM), 12);
  });

  it('liegt mit Beobachter bei dem Vielfachen seines Anzeige-Radius', () => {
    expect(cameraNearScene(0.3)).toBeCloseTo(OBSERVER_NEAR_RADII * 0.3, 12);
  });
});

describe('displayRadius', () => {
  const sun = { visualRadius: 2.5, radiusKm: 695700 };
  const earth = { visualRadius: 0.42, radiusKm: 6371.01 };
  const moon = { visualRadius: 0.12, radiusKm: 1737.4 };

  it('liefert bei Faktor 1 den Katalogradius in Szenen-Einheiten', () => {
    expect(displayRadius(sun, 1)).toBeCloseTo(kmToScene(695700), 12);
    expect(displayRadius(earth, 1)).toBeCloseTo(kmToScene(6371.01), 12);
  });

  it('skaliert jeden Körper mit demselben Faktor', () => {
    expect(displayRadius(earth, 10)).toBeCloseTo(10 * displayRadius(earth, 1), 12);
    expect(displayRadius(sun, 0.1)).toBeCloseTo(0.1 * displayRadius(sun, 1), 12);
  });

  it('behält das Größenverhältnis zwischen Körpern bei jedem Faktor', () => {
    for (const scale of [0.1, 1, 10]) {
      expect(displayRadius(sun, scale) / displayRadius(moon, scale)).toBeCloseTo(695700 / 1737.4, 6);
    }
  });

  it('fällt ohne Katalogradius auf den Darstellungsradius zurück', () => {
    expect(displayRadius({ visualRadius: 0.05 }, 2)).toBeCloseTo(0.1, 12);
  });
});

describe('Größenfaktor am Schieberegler', () => {
  it('rastet nahe 1 auf Originalgröße ein', () => {
    expect(scaleFromSliderExponent(0.01)).toBe(1);
    expect(scaleFromSliderExponent(-0.01)).toBe(1);
  });

  it('bildet den Regler logarithmisch auf 0,1 bis 10 ab', () => {
    expect(scaleFromSliderExponent(-1)).toBeCloseTo(DISPLAY_SCALE_MIN, 12);
    expect(scaleFromSliderExponent(1)).toBeCloseTo(DISPLAY_SCALE_MAX, 12);
    expect(scaleFromSliderExponent(0.5)).toBeCloseTo(Math.sqrt(10), 12);
  });

  it('kehrt die Umrechnung um', () => {
    expect(sliderExponentFromScale(scaleFromSliderExponent(0.37))).toBeCloseTo(0.37, 12);
  });

  it('lässt Werte außerhalb des Rasters unverändert', () => {
    expect(snapScaleExponent(0.5)).toBe(0.5);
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

  it('setzt Monde auf ihre echte Entfernung vom Planeten', () => {
    const o = displayOffset({ x: 384400, y: 0, z: 0 });
    expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(kmToScene(384400), 12);
  });

  it('liefert Null bei Abstand 0', () => {
    const o = displayOffset({ x: 0, y: 0, z: 0 });
    expect(o.x).toBeCloseTo(0, 12);
    expect(o.y).toBeCloseTo(0, 12);
    expect(o.z).toBeCloseTo(0, 12);
  });
});
