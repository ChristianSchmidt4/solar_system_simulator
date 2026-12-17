import { describe, expect, it } from 'vitest';
import {
  centerOfMass,
  centerOfMassVelocity,
  kineticEnergy,
  potentialEnergy,
  relativeAngularMomentumError,
  relativeEnergyError,
  totalAngularMomentum,
  totalEnergy,
  totalMass,
  totalMomentum,
} from '../../src/physics/ConservationLaws.js';
import type { MassPoint } from '../../src/physics/ConservationLaws.js';
import { GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2 as G, gmFromMassKg, massKgFromGm } from '../../src/physics/PhysicalConstants.js';

const p = (gm: number, pos: [number, number, number], vel: [number, number, number]): MassPoint => ({
  gm,
  position: { x: pos[0], y: pos[1], z: pos[2] },
  velocity: { x: vel[0], y: vel[1], z: vel[2] },
});

describe('Erhaltungsgrößen', () => {
  const a = p(6 * G, [0, 0, 0], [0, 0, 0]); // m = 6 kg
  const b = p(2 * G, [4, 0, 0], [0, 3, 0]); // m = 2 kg

  it('rechnet Masse und GM konsistent um', () => {
    expect(massKgFromGm(gmFromMassKg(5.972e24))).toBeCloseTo(5.972e24, -9);
    expect(totalMass([a, b])).toBeCloseTo(8, 12);
  });

  it('kinetische Energie: ½·m·v²', () => {
    expect(kineticEnergy([a, b])).toBeCloseTo(0.5 * 2 * 9, 12);
  });

  it('potenzielle Energie: −G·m1·m2/r', () => {
    // G·m1·m2/r mit G-Anteil im GM: GM1·GM2/(G·r) = G·6·2/4
    expect(potentialEnergy([a, b])).toBeCloseTo(-(G * 6 * 2) / 4, 25);
  });

  it('Gesamtenergie = kinetisch + potenziell', () => {
    const e = totalEnergy([a, b]);
    expect(e.total).toBe(e.kinetic + e.potential);
  });

  it('Impuls, Drehimpuls und Schwerpunkt', () => {
    expect(totalMomentum([a, b])).toMatchObject({ x: 0, y: 6, z: 0 });
    // L = 2·(4,0,0)×(0,3,0) = 2·(0,0,12) = (0,0,24)
    expect(totalAngularMomentum([a, b])).toMatchObject({ x: 0, y: 0, z: 24 });
    const com = centerOfMass([a, b]);
    expect(com.x).toBeCloseTo(1, 12);
    expect(centerOfMassVelocity([a, b]).y).toBeCloseTo(6 / 8, 12);
  });

  it('Testteilchen (GM = 0) tragen nichts bei', () => {
    const t = p(0, [100, 0, 0], [50, 50, 50]);
    expect(totalMomentum([a, b, t])).toEqual(totalMomentum([a, b]));
    expect(potentialEnergy([a, b, t])).toBe(potentialEnergy([a, b]));
    expect(centerOfMass([a, b, t])).toEqual(centerOfMass([a, b]));
  });

  it('Schwerpunkt bei Gesamtmasse 0 und Singularität der Energie', () => {
    expect(() => centerOfMass([p(0, [0, 0, 0], [0, 0, 0])])).toThrow(RangeError);
    expect(() => potentialEnergy([p(1, [1, 1, 1], [0, 0, 0]), p(1, [1, 1, 1], [0, 0, 0])])).toThrow(RangeError);
  });

  it('relative Abweichungen', () => {
    expect(relativeEnergyError(-100, -101)).toBeCloseTo(-0.01, 15);
    expect(relativeEnergyError(100, 99)).toBeCloseTo(-0.01, 15);
    expect(() => relativeEnergyError(0, 1)).toThrow(RangeError);
    expect(relativeAngularMomentumError({ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 11 })).toBeCloseTo(0.1, 15);
    expect(() => relativeAngularMomentumError({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })).toThrow(RangeError);
  });
});
