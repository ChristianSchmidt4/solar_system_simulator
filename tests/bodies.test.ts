import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../engine/src/index.js';
import { BODIES, SPHERE_SEGMENTS, SUN_ID, findBody, sphereSegmentsOf } from '../src/simulation/bodies';

describe('BODIES', () => {
  it('entspricht exakt dem Engine-Katalog (Single Source of Truth)', () => {
    const catalog = DEFAULT_CATALOG.definitions();
    expect(BODIES.map((b) => b.id)).toEqual(catalog.map((d) => d.id));
    for (const def of catalog) {
      const body = findBody(def.id)!;
      expect(body.name).toBe(def.name);
      expect(body.parent).toBe(def.parentId);
      expect(body.radiusKm).toBe(def.radiusKm);
      expect(body.gm).toBe(def.gm);
    }
  });

  it('enthält die Sonne als einzigen Körper ohne Eltern-Körper', () => {
    const roots = BODIES.filter((b) => b.parent === undefined);
    expect(roots.map((b) => b.id)).toEqual([SUN_ID]);
  });

  it('hat für jeden Eltern-Verweis einen vorherigen Eintrag', () => {
    BODIES.forEach((body, index) => {
      if (!body.parent) return;
      const parentIndex = BODIES.findIndex((b) => b.id === body.parent);
      expect(parentIndex, `${body.id} → ${body.parent}`).toBeGreaterThanOrEqual(0);
      expect(parentIndex).toBeLessThan(index);
    });
  });

  it('hat für jeden Körper Darstellungsdaten mit positivem Radius', () => {
    for (const body of BODIES) {
      expect(body.visualRadius, body.id).toBeGreaterThan(0);
      expect(body.description, body.id).not.toBe('');
    }
  });

  it('stellt Monde kleiner dar als ihren Planeten', () => {
    for (const body of BODIES) {
      if (!body.parent || body.parent === SUN_ID) continue;
      expect(body.visualRadius, body.id).toBeLessThan(findBody(body.parent)!.visualRadius);
    }
  });

  it('kennt nur Segment-Einträge für Katalogkörper, mit sinnvollen Werten', () => {
    const ids = new Set(BODIES.map((b) => b.id));
    for (const id of Object.keys(SPHERE_SEGMENTS)) {
      expect(ids.has(id), id).toBe(true);
    }
    for (const body of BODIES) {
      const { width, height } = sphereSegmentsOf(body.id);
      expect(Number.isInteger(width) && width >= 3, body.id).toBe(true);
      expect(Number.isInteger(height) && height >= 2, body.id).toBe(true);
      expect(width * height, body.id).toBeLessThanOrEqual(16384);
    }
  });

  it('gibt Körpern ohne Eintrag 48×32 Segmente', () => {
    expect(sphereSegmentsOf('999999')).toEqual({ width: 48, height: 32 });
  });
});
