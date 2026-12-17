import type { Vec3 } from '../math/Vector3.js';
import type { CelestialBodyState } from '../models/CelestialBody.js';
import type { Epoch } from '../time/Epoch.js';

/**
 * Simulationszeit: Ephemeridenzeit (TDB) des aktuellen Zustands und die seit dem Start
 * vergangenen Simulationssekunden (negativ bei Rückwärtsrechnung).
 */
export interface SimulationTime {
  readonly epoch: Epoch;
  readonly elapsedSeconds: number;
}

/**
 * Unveränderliche Momentaufnahme. Positionen in km, Geschwindigkeiten in km/s, Ekliptik J2000,
 * Ursprung Sonnensystem-Baryzentrum (laut Horizons, siehe engine/README.md). Änderungen am Objekt
 * wirken nicht auf die Simulation zurück.
 */
export interface SimulationSnapshot {
  readonly time: SimulationTime;
  readonly bodies: readonly CelestialBodyState[];
}

/** Zustand von `target` relativ zu `reference` (target − reference). */
export interface RelativeState {
  readonly referenceId: string;
  readonly targetId: string;
  /** km */
  readonly position: Vec3;
  /** km/s */
  readonly velocity: Vec3;
  /** Betrag der Relativposition in km. */
  readonly distance: number;
  /** Betrag der Relativgeschwindigkeit in km/s. */
  readonly relativeSpeed: number;
}

/** Körper, der aus der Simulation ausgeschlossen wurde, samt Begründung. */
export interface ExcludedBody {
  readonly id: string;
  readonly name: string;
  readonly reason: 'missing-gm' | 'missing-ephemeris';
  readonly detail: string;
}
