import { describe, expect, it } from 'vitest';
import { CelestialBodyCatalog, DEFAULT_BODY_DEFINITIONS, DEFAULT_CATALOG } from '../../src/astronomy/CelestialBodyCatalog.js';

const PLANET_IDS = ['10', '199', '299', '399', '499', '599', '699', '799', '899', '999', '2000001'];
const MOON_IDS = [
  '301', '401', '402', '501', '502', '503', '504', '505', '506', '514', '516', '601', '602', '603', '604', '605', '606',
  '607', '608', '609', '610', '611', '612', '615', '616', '617', '618', '701', '702', '703', '704', '705', '801', '802',
  '901', '902', '903',
];

describe('CelestialBodyCatalog', () => {
  it('enthält Sonne, Planeten, Pluto und alle geforderten Monde', () => {
    const ids = DEFAULT_CATALOG.definitions().map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining([...PLANET_IDS, ...MOON_IDS]));
    expect(ids).toHaveLength(PLANET_IDS.length + MOON_IDS.length);
  });

  it('stellt Eltern vor Kinder und verweist nur auf vorhandene Eltern', () => {
    const seen = new Set<string>();
    for (const d of DEFAULT_BODY_DEFINITIONS) {
      if (d.parentId !== undefined) expect(seen.has(d.parentId)).toBe(true);
      seen.add(d.id);
    }
  });

  it('hat für jeden Körper außer Nereid einen positiven endlichen GM-Wert samt Quelle', () => {
    for (const d of DEFAULT_BODY_DEFINITIONS) {
      expect(d.gmSource.length).toBeGreaterThan(10);
      if (d.id === '802') continue;
      expect(d.gm).not.toBeNull();
      expect(Number.isFinite(d.gm!) && d.gm! > 0).toBe(true);
    }
  });

  it('behandelt den fehlenden GM-Wert von Nereid ausdrücklich', () => {
    const nereid = DEFAULT_CATALOG.get('802')!;
    expect(nereid.gm).toBeNull();
    expect(nereid.gmSource).toMatch(/Kein zuverlässiger GM-Wert/);
  });

  it('GM-Werte stimmen mit den dokumentierten Horizons-Werten überein (Stichproben)', () => {
    expect(DEFAULT_CATALOG.get('10')!.gm).toBeCloseTo(132712440041.93938, 3);
    expect(DEFAULT_CATALOG.get('399')!.gm).toBe(398600.435436);
    expect(DEFAULT_CATALOG.get('301')!.gm).toBe(4902.800066);
    expect(DEFAULT_CATALOG.get('599')!.gm).toBe(126686531.9);
    expect(DEFAULT_CATALOG.get('606')!.gm).toBe(8978.1371);
  });

  it('Erde-Mond-System passt zur NAIF-Konstante (DE440, relativ < 1e-6)', () => {
    const earth = DEFAULT_CATALOG.get('399')!.gm!;
    const moon = DEFAULT_CATALOG.get('301')!.gm!;
    const naifEarthMoonBarycenter = 4.0350323562548019e5;
    expect(Math.abs(earth + moon - naifEarthMoonBarycenter) / naifEarthMoonBarycenter).toBeLessThan(1e-6);
  });

  it('ist dynamisch erweiterbar und validiert Eingaben', () => {
    const c = new CelestialBodyCatalog([]);
    c.add({ id: '10', name: 'Sonne', gm: 1, gmSource: 'Test' });
    c.add({ id: '2000001', name: 'Ceres', gm: 62.6, gmSource: 'Test', parentId: '10' });
    expect(c.has('2000001')).toBe(true);
    expect(() => c.add({ id: '10', name: 'Doppelt', gm: 1, gmSource: 'T' })).toThrow(/bereits/);
    expect(() => c.add({ id: '5', name: 'X', gm: -1, gmSource: 'T' })).toThrow(RangeError);
    expect(() => c.add({ id: '5', name: 'X', gm: Number.NaN, gmSource: 'T' })).toThrow(RangeError);
    expect(() => c.add({ id: 'abc', name: 'X', gm: 1, gmSource: 'T' })).toThrow(RangeError);
    expect(() => c.add({ id: '6', name: 'X', gm: 1, gmSource: 'T', parentId: '99' })).toThrow(/Eltern-Körper/);
    expect(() => c.add({ id: '7', name: 'X', gm: 1, gmSource: 'T', radiusKm: -1 })).toThrow(RangeError);
    expect(() => c.remove('10')).toThrow(/Kind/);
    expect(c.remove('2000001')).toBe(true);
  });

  it('subset enthält Vorfahren', () => {
    const sub = DEFAULT_CATALOG.subset(['301']);
    expect(sub.definitions().map((d) => d.id)).toEqual(['10', '399', '301']);
    expect(() => DEFAULT_CATALOG.subset(['424242'])).toThrow(RangeError);
  });

  it('Katalogeinträge sind unveränderlich', () => {
    expect(Object.isFrozen(DEFAULT_CATALOG.get('399'))).toBe(true);
  });
});
