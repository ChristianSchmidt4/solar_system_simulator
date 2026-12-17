import type { HorizonsClient } from '../astronomy/HorizonsClient.js';
import { compareStates } from './Comparison.js';
import type { BodyComparison, ComparisonSummary } from './Comparison.js';
import type { SimulationSnapshot } from '../simulation/SimulationState.js';
import type { Epoch } from '../time/Epoch.js';
import type { StateVector } from '../models/StateVector.js';

export interface HorizonsComparisonResult {
  /** Zeitpunkt des Vergleichs (TDB). */
  readonly epoch: Epoch;
  /** Seit dem Start der Simulation vergangene Sekunden zum Vergleichszeitpunkt. */
  readonly elapsedSeconds: number;
  readonly bodies: readonly BodyComparison[];
  readonly summary: ComparisonSummary;
  /** Körper der Simulation, für die Horizons zum Zeitpunkt keine Ephemeride hat (nicht verglichen). */
  readonly skippedBodyIds: readonly string[];
}

/**
 * Vergleicht eine Momentaufnahme mit den Horizons-Zuständen für denselben Zeitpunkt.
 * Die Abweichungen sind keine Aussage über eine "Genauigkeit" der Engine im Allgemeinen, sondern über
 * dieses Szenario (Integrator, Zeitschritt, Dauer, Körperauswahl, Modellumfang).
 */
export async function compareWithHorizons(
  snapshot: SimulationSnapshot,
  client: HorizonsClient,
  options: { readonly signal?: AbortSignal } = {},
): Promise<HorizonsComparisonResult> {
  const set = await client.getStateVectors(
    snapshot.bodies.map((b) => b.id),
    snapshot.time.epoch,
    { onMissingEphemeris: 'skip', signal: options.signal },
  );
  const reference = new Map<string, StateVector>();
  for (const [id, state] of set.states) reference.set(id, { position: state.position, velocity: state.velocity });
  const { bodies, summary } = compareStates(snapshot.bodies, reference);
  return Object.freeze({
    epoch: snapshot.time.epoch,
    elapsedSeconds: snapshot.time.elapsedSeconds,
    bodies,
    summary,
    skippedBodyIds: Object.freeze([...set.failures.keys()]),
  });
}
