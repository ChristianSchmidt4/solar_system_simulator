import { describe, expect, it } from 'vitest';
import { GravitySingularityError, accelerationAt, computeAccelerations } from '../../src/physics/Gravity.js';

const GM_EARTH = 398600.435436; // km³/s²
const GM_SUN = 132712440041.93938;

function accel(positions: number[], gm: number[]): Float64Array {
  const out = new Float64Array(positions.length);
  computeAccelerations(Float64Array.from(positions), Float64Array.from(gm), out);
  return out;
}

/** Direkte Umsetzung der Formel a_i = Σ_{j≠i} GM_j (r_j − r_i)/|r_j − r_i|³ ohne Paarsymmetrie. */
function reference(positions: Float64Array, gm: Float64Array): Float64Array {
  const n = gm.length;
  const out = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const d = [0, 1, 2].map((k) => positions[3 * j + k]! - positions[3 * i + k]!);
      const r = Math.hypot(d[0]!, d[1]!, d[2]!);
      for (let k = 0; k < 3; k++) out[3 * i + k] = out[3 * i + k]! + (gm[j]! * d[k]!) / r ** 3;
    }
  }
  return out;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('Gravitationsbeschleunigung', () => {
  it('hat die richtige Größe in km/s²: Erdoberfläche ≈ 9,82 m/s²', () => {
    const r = 6371.01;
    const a = accel([0, 0, 0, r, 0, 0], [GM_EARTH, 0]);
    // Körper 1 (bei +x) wird zum Ursprung gezogen
    expect(a[3]).toBeCloseTo(-GM_EARTH / (r * r), 15);
    expect(Math.abs(a[3]!) * 1000).toBeCloseTo(9.82, 2);
    expect(a[4]).toBe(0);
    expect(a[5]).toBe(0);
  });

  it('Sonne zieht die Erde mit ≈ 5,93e-6 km/s² an (1 AU)', () => {
    const au = 149597870.7;
    const a = accel([0, 0, 0, au, 0, 0], [GM_SUN, 0]);
    expect(a[3]).toBeCloseTo(-GM_SUN / au ** 2, 12);
    expect(Math.abs(a[3]!)).toBeCloseTo(5.93e-6, 8);
  });

  it('zeigt in Richtung der Quelle, auch schräg im Raum', () => {
    const a = accel([0, 0, 0, 3, 4, 12], [1000, 0]);
    // Körper 1 → Richtung (−3,−4,−12)/13, Betrag GM/169
    const mag = 1000 / 169;
    expect(a[3]).toBeCloseTo((-3 / 13) * mag, 12);
    expect(a[4]).toBeCloseTo((-4 / 13) * mag, 12);
    expect(a[5]).toBeCloseTo((-12 / 13) * mag, 12);
  });

  it('erfüllt Symmetrie: GM_i·a_i = −GM_j·a_j (actio = reactio)', () => {
    const a = accel([1, 2, 3, -40, 15, 9], [5e5, 2e4]);
    for (let k = 0; k < 3; k++) {
      const f1 = 5e5 * a[k]!;
      const f2 = 2e4 * a[3 + k]!;
      expect(Math.abs(f1 + f2)).toBeLessThanOrEqual(1e-14 * Math.abs(f1));
    }
  });

  it('Gesamtkraft aller Körper summiert sich zu null (Impulserhaltung)', () => {
    const rnd = seededRandom(1);
    const n = 40;
    const pos = Float64Array.from({ length: 3 * n }, () => (rnd() - 0.5) * 1e6);
    const gm = Float64Array.from({ length: n }, () => rnd() * 1e5 + 1);
    const out = new Float64Array(3 * n);
    computeAccelerations(pos, gm, out);
    let scale = 0;
    const net = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        net[k]! += gm[i]! * out[3 * i + k]!;
        scale += Math.abs(gm[i]! * out[3 * i + k]!);
      }
    }
    for (const c of net) expect(Math.abs(c) / scale).toBeLessThan(1e-13);
  });

  it('stimmt mit der direkten Formel (ohne Paarsymmetrie) überein', () => {
    const rnd = seededRandom(7);
    const n = 25;
    const pos = Float64Array.from({ length: 3 * n }, () => (rnd() - 0.5) * 1e8);
    const gm = Float64Array.from({ length: n }, () => rnd() * 1e6);
    const fast = new Float64Array(3 * n);
    computeAccelerations(pos, gm, fast);
    const ref = reference(pos, gm);
    for (let k = 0; k < fast.length; k++) expect(fast[k]!).toBeCloseTo(ref[k]!, 18);
    for (let k = 0; k < fast.length; k++) {
      expect(Math.abs(fast[k]! - ref[k]!)).toBeLessThanOrEqual(1e-13 * Math.abs(ref[k]!) + 1e-30);
    }
  });

  it('Körper mit GM = 0 üben keine Kraft aus, spüren sie aber', () => {
    const a = accel([0, 0, 0, 10, 0, 0, 20, 0, 0], [1000, 0, 0]);
    expect(a[0]).toBe(0);
    expect(a[3]).toBeLessThan(0);
    expect(a[6]).toBeLessThan(0);
    expect(a[6]!).toBeCloseTo(-1000 / 400, 12);
  });

  it('wirft bei identischen Positionen einen GravitySingularityError (kein stilles Softening)', () => {
    expect(() => accel([1, 1, 1, 1, 1, 1], [1, 1])).toThrow(GravitySingularityError);
    expect(() => accel([0, 0, 0, 1e-9, 0, 0], [1, 1])).toThrow(/Singularität/);
  });

  it('wirft bei nicht endlichen Positionen', () => {
    expect(() => accel([0, 0, 0, Number.NaN, 0, 0], [1, 1])).toThrow(GravitySingularityError);
    expect(() => accel([0, 0, 0, Infinity, 0, 0], [1, 1])).toThrow(GravitySingularityError);
  });

  it('Schwelle ist konfigurierbar', () => {
    const pos = Float64Array.from([0, 0, 0, 1e-4, 0, 0]);
    const gm = Float64Array.from([1, 1]);
    const out = new Float64Array(6);
    expect(() => computeAccelerations(pos, gm, out, { minDistanceSquared: 1 })).toThrow(GravitySingularityError);
    expect(() => computeAccelerations(pos, gm, out, { minDistanceSquared: 1e-12 })).not.toThrow();
  });

  it('prüft Array-Längen und überschreibt das Ausgabearray vollständig', () => {
    expect(() => computeAccelerations(new Float64Array(6), new Float64Array(3), new Float64Array(6))).toThrow(RangeError);
    const out = new Float64Array(6).fill(99);
    computeAccelerations(Float64Array.from([0, 0, 0, 5, 0, 0]), Float64Array.from([1, 1]), out);
    expect(out[1]).toBe(0);
    expect(out[0]).toBeCloseTo(1 / 25, 15);
  });

  it('accelerationAt entspricht der Summenformel', () => {
    const a = accelerationAt({ x: 0, y: 0, z: 0 }, Float64Array.from([10, 0, 0, 0, 20, 0]), Float64Array.from([100, 400]));
    expect(a.x).toBeCloseTo(100 / 100, 12);
    expect(a.y).toBeCloseTo(400 / 400, 12);
    expect(() => accelerationAt({ x: 10, y: 0, z: 0 }, Float64Array.from([10, 0, 0]), Float64Array.from([1]))).toThrow(
      GravitySingularityError,
    );
  });
});
