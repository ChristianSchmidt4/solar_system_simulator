import { CompensatedSum } from '../math/Summation.js';
import { Vector3, frozenVec3 } from '../math/Vector3.js';
import type { Vec3 } from '../math/Vector3.js';
import { GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2 } from './PhysicalConstants.js';

/**
 * Erhaltungsgrößen des simulierten Newtonschen Systems.
 *
 * Massen ergeben sich aus `m = GM / G` mit der CODATA-Konstante G. Die Energie wird so aus denselben
 * GM-Werten berechnet, mit denen die Dynamik rechnet, und ist deshalb für das simulierte System
 * konsistent. Relative Größen sind unabhängig von G.
 *
 * Einheiten: Energie in kg·km²/s² (= 10⁶ J), Impuls in kg·km/s, Drehimpuls in kg·km²/s,
 * Schwerpunkt in km, Schwerpunktgeschwindigkeit in km/s.
 *
 * Körper ohne Masse (GM = 0, Testteilchen) tragen zu allen Größen nichts bei.
 */
export interface MassPoint {
  /** km³/s² */
  readonly gm: number;
  /** km */
  readonly position: Vec3;
  /** km/s */
  readonly velocity: Vec3;
}

export interface EnergyBreakdown {
  readonly kinetic: number;
  readonly potential: number;
  readonly total: number;
}

export interface ConservedQuantities {
  readonly energy: EnergyBreakdown;
  readonly momentum: Vec3;
  readonly angularMomentum: Vec3;
  readonly centerOfMass: Vec3;
  readonly centerOfMassVelocity: Vec3;
  readonly totalMass: number;
}

function massOf(point: MassPoint): number {
  return point.gm / GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2;
}

export function totalMass(bodies: readonly MassPoint[]): number {
  const sum = new CompensatedSum();
  for (const b of bodies) sum.add(massOf(b));
  return sum.value;
}

export function kineticEnergy(bodies: readonly MassPoint[]): number {
  const sum = new CompensatedSum();
  for (const b of bodies) sum.add(0.5 * massOf(b) * Vector3.lengthSquared(b.velocity));
  return sum.value;
}

/** Potenzielle Energie `−Σ_{i<j} G·m_i·m_j / r_ij` = `−Σ GM_i·GM_j / (G·r_ij)`. */
export function potentialEnergy(bodies: readonly MassPoint[]): number {
  const sum = new CompensatedSum();
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    if (a.gm === 0) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      if (b.gm === 0) continue;
      const r = Vector3.distance(a.position, b.position);
      if (!(r > 0)) throw new RangeError(`Potenzielle Energie nicht definiert: Körper ${i} und ${j} am selben Ort.`);
      sum.add(-(a.gm * b.gm) / (GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2 * r));
    }
  }
  return sum.value;
}

export function totalEnergy(bodies: readonly MassPoint[]): EnergyBreakdown {
  const kinetic = kineticEnergy(bodies);
  const potential = potentialEnergy(bodies);
  return Object.freeze({ kinetic, potential, total: kinetic + potential });
}

/** Gesamtimpuls `P = Σ m_i·v_i`. */
export function totalMomentum(bodies: readonly MassPoint[]): Vec3 {
  const x = new CompensatedSum();
  const y = new CompensatedSum();
  const z = new CompensatedSum();
  for (const b of bodies) {
    const m = massOf(b);
    x.add(m * b.velocity.x);
    y.add(m * b.velocity.y);
    z.add(m * b.velocity.z);
  }
  return frozenVec3(x.value, y.value, z.value);
}

/** Gesamtdrehimpuls `L = Σ m_i·(r_i × v_i)` bezüglich des Koordinatenursprungs. */
export function totalAngularMomentum(bodies: readonly MassPoint[]): Vec3 {
  const x = new CompensatedSum();
  const y = new CompensatedSum();
  const z = new CompensatedSum();
  const c = new Vector3();
  for (const b of bodies) {
    const m = massOf(b);
    Vector3.cross(b.position, b.velocity, c);
    x.add(m * c.x);
    y.add(m * c.y);
    z.add(m * c.z);
  }
  return frozenVec3(x.value, y.value, z.value);
}

/** Massenschwerpunkt `R = Σ m_i·r_i / Σ m_i`. Gesamtmasse 0 ist ein Fehler. */
export function centerOfMass(bodies: readonly MassPoint[]): Vec3 {
  return massWeighted(bodies, (b) => b.position);
}

/** Schwerpunktgeschwindigkeit `V = P / M`. */
export function centerOfMassVelocity(bodies: readonly MassPoint[]): Vec3 {
  return massWeighted(bodies, (b) => b.velocity);
}

function massWeighted(bodies: readonly MassPoint[], pick: (b: MassPoint) => Vec3): Vec3 {
  const x = new CompensatedSum();
  const y = new CompensatedSum();
  const z = new CompensatedSum();
  const mass = new CompensatedSum();
  for (const b of bodies) {
    const m = massOf(b);
    const v = pick(b);
    x.add(m * v.x);
    y.add(m * v.y);
    z.add(m * v.z);
    mass.add(m);
  }
  if (!(mass.value > 0)) throw new RangeError('Gesamtmasse ist 0, Schwerpunkt nicht definiert.');
  return frozenVec3(x.value / mass.value, y.value / mass.value, z.value / mass.value);
}

export function computeConservedQuantities(bodies: readonly MassPoint[]): ConservedQuantities {
  return Object.freeze({
    energy: totalEnergy(bodies),
    momentum: totalMomentum(bodies),
    angularMomentum: totalAngularMomentum(bodies),
    centerOfMass: centerOfMass(bodies),
    centerOfMassVelocity: centerOfMassVelocity(bodies),
    totalMass: totalMass(bodies),
  });
}

/** Relative Energieabweichung `(E − E₀) / |E₀|`. */
export function relativeEnergyError(initialEnergy: number, currentEnergy: number): number {
  if (!(initialEnergy !== 0) || !Number.isFinite(initialEnergy)) {
    throw new RangeError(`Anfangsenergie ${initialEnergy} erlaubt keine relative Abweichung.`);
  }
  return (currentEnergy - initialEnergy) / Math.abs(initialEnergy);
}

/** Abweichung des Gesamtimpulses vom Anfangswert, bezogen auf den Betragsimpuls `Σ m_i·|v_i|` (Skala). */
export function relativeMomentumError(initial: Vec3, current: Vec3, bodies: readonly MassPoint[]): number {
  const scale = new CompensatedSum();
  for (const b of bodies) scale.add(massOf(b) * Vector3.length(b.velocity));
  if (!(scale.value > 0)) throw new RangeError('Impulsskala ist 0.');
  return Vector3.distance(initial, current) / scale.value;
}

/** Relative Drehimpulsabweichung `|L − L₀| / |L₀|`. */
export function relativeAngularMomentumError(initial: Vec3, current: Vec3): number {
  const norm = Vector3.length(initial);
  if (!(norm > 0)) throw new RangeError('Anfangsdrehimpuls ist 0, relative Abweichung nicht definiert.');
  return Vector3.distance(initial, current) / norm;
}
