import { describe, expect, it } from 'vitest';
import { Vector3, frozenVec3 } from '../../src/math/Vector3.js';
import { CompensatedSum } from '../../src/math/Summation.js';

describe('Vector3', () => {
  const a = new Vector3(1, 2, 3);
  const b = new Vector3(-4, 5, 0.5);

  it('addiert und subtrahiert', () => {
    expect(Vector3.add(a, b)).toMatchObject({ x: -3, y: 7, z: 3.5 });
    expect(Vector3.subtract(a, b)).toMatchObject({ x: 5, y: -3, z: 2.5 });
  });

  it('multipliziert mit Skalar und dividiert', () => {
    expect(Vector3.scale(a, 2)).toMatchObject({ x: 2, y: 4, z: 6 });
    expect(Vector3.divide(a, 2)).toMatchObject({ x: 0.5, y: 1, z: 1.5 });
  });

  it('weist Division durch 0 und nicht endliche Divisoren ab', () => {
    expect(() => Vector3.divide(a, 0)).toThrow(RangeError);
    expect(() => Vector3.divide(a, Number.NaN)).toThrow(RangeError);
    expect(() => Vector3.divide(a, Infinity)).toThrow(RangeError);
  });

  it('berechnet Betrag und quadrierten Betrag', () => {
    expect(Vector3.lengthSquared(new Vector3(3, 4, 12))).toBe(169);
    expect(Vector3.length(new Vector3(3, 4, 12))).toBe(13);
  });

  it('normalisiert auf Länge 1 und weist den Nullvektor ab', () => {
    const n = Vector3.normalize(new Vector3(0, 3, 4));
    expect(n.x).toBe(0);
    expect(n.y).toBeCloseTo(0.6, 15);
    expect(n.z).toBeCloseTo(0.8, 15);
    expect(Vector3.length(n)).toBeCloseTo(1, 15);
    expect(() => Vector3.normalize(new Vector3())).toThrow(RangeError);
  });

  it('berechnet Skalar- und Kreuzprodukt', () => {
    expect(Vector3.dot(a, b)).toBe(-4 + 10 + 1.5);
    const x = new Vector3(1, 0, 0);
    const y = new Vector3(0, 1, 0);
    expect(Vector3.cross(x, y)).toMatchObject({ x: 0, y: 0, z: 1 });
    expect(Vector3.cross(y, x)).toMatchObject({ x: 0, y: 0, z: -1 });
    const c = Vector3.cross(a, b);
    expect(Vector3.dot(c, a)).toBeCloseTo(0, 12);
    expect(Vector3.dot(c, b)).toBeCloseTo(0, 12);
  });

  it('berechnet Abstände', () => {
    expect(Vector3.distance(new Vector3(1, 1, 1), new Vector3(4, 5, 1))).toBe(5);
    expect(Vector3.distanceSquared(new Vector3(1, 1, 1), new Vector3(4, 5, 1))).toBe(25);
  });

  it('vermeidet Überlauf bei großen Beträgen', () => {
    expect(Vector3.length(new Vector3(1e200, 1e200, 0))).toBeCloseTo(Math.SQRT2 * 1e200, -190);
  });

  it('schreibt in den Zielvektor ohne Neuallokation, auch bei Aliasing', () => {
    const out = new Vector3();
    expect(Vector3.add(a, b, out)).toBe(out);
    const v = new Vector3(1, 2, 3);
    Vector3.cross(v, new Vector3(0, 0, 1), v);
    expect(v).toMatchObject({ x: 2, y: -1, z: 0 });
    Vector3.scale(v, 3, v);
    expect(v).toMatchObject({ x: 6, y: -3, z: 0 });
  });

  it('erkennt nicht endliche Komponenten', () => {
    expect(Vector3.isFinite(a)).toBe(true);
    expect(Vector3.isFinite(new Vector3(1, Number.NaN, 0))).toBe(false);
    expect(Vector3.isFinite(new Vector3(1, 0, Infinity))).toBe(false);
  });

  it('frozenVec3 liefert unveränderliche Objekte', () => {
    const v = frozenVec3(1, 2, 3);
    expect(Object.isFrozen(v)).toBe(true);
    expect(() => {
      (v as { x: number }).x = 5;
    }).toThrow(TypeError);
  });
});

describe('CompensatedSum', () => {
  it('summiert genauer als naive Summation', () => {
    const naive = [1e16, 1, -1e16, 1].reduce((s, x) => s + x, 0);
    const sum = new CompensatedSum();
    for (const x of [1e16, 1, -1e16, 1]) sum.add(x);
    expect(naive).not.toBe(2);
    expect(sum.value).toBe(2);
  });
});
