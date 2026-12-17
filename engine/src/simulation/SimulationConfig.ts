import type { HorizonsClient } from '../astronomy/HorizonsClient.js';
import { CelestialBodyCatalog, DEFAULT_CATALOG } from '../astronomy/CelestialBodyCatalog.js';
import type { CelestialBodyDefinition } from '../models/CelestialBody.js';
import type { IntegratorType } from '../integrators/Integrator.js';

/** Behandlung von Körpern ohne zuverlässigen GM-Wert. */
export type MissingGmPolicy =
  /** `initialize` schlägt mit {@link MissingGmError} fehl. */
  | 'error'
  /** Der Körper wird mit GM = 0 simuliert: er spürt Gravitation, übt aber keine aus. Kennzeichnung: `gmStatus: 'test-particle'`. */
  | 'test-particle'
  /** Der Körper wird nicht simuliert. */
  | 'exclude';

/** Behandlung von Körpern, für die Horizons zum Zeitpunkt keine Ephemeride hat. */
export type MissingEphemerisPolicy = 'error' | 'exclude';

export interface SimulationConfig {
  /** Körperkatalog. Standard: {@link DEFAULT_CATALOG}. Der Katalog wird beim Erzeugen kopiert. */
  readonly catalog?: CelestialBodyCatalog | readonly CelestialBodyDefinition[];
  /** Beschränkt die Simulation auf diese IDs (Reihenfolge des Katalogs bleibt erhalten). */
  readonly bodyIds?: readonly string[];
  /** Horizons-Client für `initialize` und `compareWithHorizons`. Standard: neuer Client mit Cache. */
  readonly client?: HorizonsClient;
  /** Standard: `velocity-verlet`. */
  readonly integrator?: IntegratorType;
  /** Zeitschritt in Sekunden. Standard: 600. */
  readonly timeStepSeconds?: number;
  /** Standard: `test-particle`. */
  readonly missingGm?: MissingGmPolicy;
  /** Standard: `error`. */
  readonly onMissingEphemeris?: MissingEphemerisPolicy;
  /** Richtwert für die Zeitschrittprüfung: Mindestzahl Schritte pro Umlauf. Standard: 100. */
  readonly minStepsPerOrbit?: number;
  /**
   * Wenn `true`, lösen `step` und `simulate` einen {@link TimeStepError} aus, sobald der Zeitschritt
   * die Richtlinie `minStepsPerOrbit` für einen Körper verletzt. Standard: `false` (Prüfung nur über
   * `assessTimeStep()`). Die Prüfung ist eine Heuristik, keine Genauigkeitsgarantie.
   */
  readonly strictTimeStep?: boolean;
  /** Abstandsschwelle in km, unterhalb der eine Singularität gemeldet wird. Standard: 1e-6 km (1 mm). */
  readonly minDistanceKm?: number;
}

export interface ResolvedSimulationConfig {
  readonly definitions: readonly CelestialBodyDefinition[];
  readonly client: HorizonsClient | undefined;
  readonly integrator: IntegratorType;
  readonly timeStepSeconds: number;
  readonly missingGm: MissingGmPolicy;
  readonly onMissingEphemeris: MissingEphemerisPolicy;
  readonly minStepsPerOrbit: number;
  readonly strictTimeStep: boolean;
  readonly minDistanceKm: number;
}

export const DEFAULT_TIME_STEP_SECONDS = 600;
export const DEFAULT_MIN_STEPS_PER_ORBIT = 100;

export function assertValidTimeStep(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new RangeError(`Zeitschritt muss eine endliche Zahl > 0 (Sekunden) sein, erhalten: ${seconds}`);
  }
}

export function resolveConfig(config: SimulationConfig): ResolvedSimulationConfig {
  const source =
    config.catalog === undefined
      ? DEFAULT_CATALOG
      : config.catalog instanceof CelestialBodyCatalog
        ? config.catalog
        : new CelestialBodyCatalog(config.catalog);
  let definitions = source.definitions();
  if (config.bodyIds !== undefined) {
    const wanted = new Set(config.bodyIds);
    for (const id of wanted) {
      if (!source.has(id)) throw new RangeError(`Körper ${id} (bodyIds) ist nicht im Katalog.`);
    }
    definitions = definitions.filter((d) => wanted.has(d.id));
  }
  if (definitions.length === 0) throw new RangeError('Die Simulation braucht mindestens einen Körper.');

  const timeStepSeconds = config.timeStepSeconds ?? DEFAULT_TIME_STEP_SECONDS;
  assertValidTimeStep(timeStepSeconds);
  const minStepsPerOrbit = config.minStepsPerOrbit ?? DEFAULT_MIN_STEPS_PER_ORBIT;
  if (!Number.isFinite(minStepsPerOrbit) || minStepsPerOrbit <= 0) {
    throw new RangeError('minStepsPerOrbit muss eine endliche Zahl > 0 sein.');
  }
  const minDistanceKm = config.minDistanceKm ?? 1e-6;
  if (!Number.isFinite(minDistanceKm) || minDistanceKm <= 0) {
    throw new RangeError('minDistanceKm muss eine endliche Zahl > 0 sein.');
  }
  return {
    definitions,
    client: config.client,
    integrator: config.integrator ?? 'velocity-verlet',
    timeStepSeconds,
    missingGm: config.missingGm ?? 'test-particle',
    onMissingEphemeris: config.onMissingEphemeris ?? 'error',
    minStepsPerOrbit,
    strictTimeStep: config.strictTimeStep ?? false,
    minDistanceKm,
  };
}
