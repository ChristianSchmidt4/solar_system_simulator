import { CelestialBodyCatalog } from '../../src/astronomy/CelestialBodyCatalog.js';
import type { BodyStateVector } from '../../src/models/StateVector.js';
import { SolarSystemSimulation } from '../../src/simulation/SolarSystemSimulation.js';
import type { SimulationConfig } from '../../src/simulation/SimulationConfig.js';
import { epochFromTdbSeconds } from '../../src/time/Epoch.js';

/** Synthetisches Zweikörpersystem mit erfundenen, aber in sich konsistenten Werten (nur für Tests). */
export const GM_A = 4.0e5; // km³/s²
export const GM_B = 4.0e4;

export function twoBodyCatalog(): CelestialBodyCatalog {
  return new CelestialBodyCatalog([
    { id: '1', name: 'A', gm: GM_A, gmSource: 'Test' },
    { id: '2', name: 'B', gm: GM_B, gmSource: 'Test', parentId: '1' },
  ]);
}

export interface TwoBodyOrbit {
  readonly states: BodyStateVector[];
  readonly separation: number;
  readonly period: number;
  readonly semiMajorAxis: number;
  readonly eccentricity: number;
}

/**
 * Zweikörperbahn im Schwerpunktsystem. `r0` ist der Abstand im Periapsis, `eccentricity` die Exzentrizität.
 * Die Relativbahn hat a = r0/(1−e) und μ = GM_A + GM_B.
 */
export function twoBodyOrbit(r0: number, eccentricity: number): TwoBodyOrbit {
  const mu = GM_A + GM_B;
  const a = r0 / (1 - eccentricity);
  const vRel = Math.sqrt(mu * (2 / r0 - 1 / a));
  const fracA = GM_B / mu; // Anteil der Relativbewegung, den A trägt (Impulserhaltung)
  const fracB = GM_A / mu;
  const states: BodyStateVector[] = [
    {
      bodyId: '1',
      position: { x: -fracA * r0, y: 0, z: 0 },
      velocity: { x: 0, y: -fracA * vRel, z: 0 },
    },
    {
      bodyId: '2',
      position: { x: fracB * r0, y: 0, z: 0 },
      velocity: { x: 0, y: fracB * vRel, z: 0 },
    },
  ];
  return { states, separation: r0, period: 2 * Math.PI * Math.sqrt(a ** 3 / mu), semiMajorAxis: a, eccentricity };
}

export function makeTwoBodySimulation(orbit: TwoBodyOrbit, config: SimulationConfig = {}): SolarSystemSimulation {
  const sim = new SolarSystemSimulation({ catalog: twoBodyCatalog(), ...config });
  sim.initializeFromStates(epochFromTdbSeconds(0), orbit.states);
  return sim;
}
