import { Vector3, frozenVec3 } from '../math/Vector3.js';
import type { Vec3 } from '../math/Vector3.js';
import type { CelestialBodyState } from '../models/CelestialBody.js';
import type { StateVector } from '../models/StateVector.js';

/** Abweichung eines Körpers zwischen Simulation und Referenz (z. B. JPL Horizons). */
export interface BodyComparison {
  readonly bodyId: string;
  readonly name: string;
  readonly simulated: StateVector;
  readonly reference: StateVector;
  /** |r_sim − r_ref| in km. */
  readonly positionError: number;
  /** |v_sim − v_ref| in km/s. */
  readonly velocityError: number;
  /** positionError / |r_ref| (Abstand der Referenz zum Ursprung); `null`, wenn |r_ref| = 0. */
  readonly relativePositionError: number | null;
  /** velocityError / |v_ref|; `null`, wenn |v_ref| = 0. */
  readonly relativeVelocityError: number | null;
  /**
   * Fehler des Zustands relativ zum Eltern-Körper (r_body − r_parent), falls der Eltern-Körper im
   * Vergleich enthalten ist. Für Monde aussagekräftiger als der baryzentrische Fehler, der vom
   * Fehler des Planeten dominiert wird.
   */
  readonly relativeToParent?: {
    readonly parentId: string;
    readonly positionError: number;
    readonly velocityError: number;
    /** positionError / Abstand zum Eltern-Körper laut Referenz. */
    readonly relativePositionError: number | null;
  };
}

export interface ComparisonSummary {
  readonly maxPositionError: number;
  readonly maxPositionErrorBodyId: string;
  readonly maxVelocityError: number;
  readonly maxVelocityErrorBodyId: string;
}

function relativeOrNull(error: number, scale: number): number | null {
  return scale > 0 ? error / scale : null;
}

function diff(a: Vec3, b: Vec3): Vec3 {
  return frozenVec3(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Vergleicht simulierte Zustände mit Referenzzuständen. Körper, die in `reference` fehlen, werden
 * ausgelassen. Mindestens ein Körper muss verglichen werden können.
 */
export function compareStates(
  simulated: readonly CelestialBodyState[],
  reference: ReadonlyMap<string, StateVector>,
): { readonly bodies: readonly BodyComparison[]; readonly summary: ComparisonSummary } {
  const simById = new Map(simulated.map((b) => [b.id, b] as const));
  const bodies: BodyComparison[] = [];

  for (const sim of simulated) {
    const ref = reference.get(sim.id);
    if (!ref) continue;
    const positionError = Vector3.distance(sim.position, ref.position);
    const velocityError = Vector3.distance(sim.velocity, ref.velocity);

    let relativeToParent: BodyComparison['relativeToParent'];
    const parentRef = sim.parentId === undefined ? undefined : reference.get(sim.parentId);
    const parentSim = sim.parentId === undefined ? undefined : simById.get(sim.parentId);
    if (parentRef && parentSim && sim.parentId !== undefined) {
      const refRelPos = diff(ref.position, parentRef.position);
      const refRelVel = diff(ref.velocity, parentRef.velocity);
      const simRelPos = diff(sim.position, parentSim.position);
      const simRelVel = diff(sim.velocity, parentSim.velocity);
      const posErr = Vector3.distance(simRelPos, refRelPos);
      relativeToParent = Object.freeze({
        parentId: sim.parentId,
        positionError: posErr,
        velocityError: Vector3.distance(simRelVel, refRelVel),
        relativePositionError: relativeOrNull(posErr, Vector3.length(refRelPos)),
      });
    }

    bodies.push(
      Object.freeze({
        bodyId: sim.id,
        name: sim.name,
        simulated: Object.freeze({ position: sim.position, velocity: sim.velocity }),
        reference: ref,
        positionError,
        velocityError,
        relativePositionError: relativeOrNull(positionError, Vector3.length(ref.position)),
        relativeVelocityError: relativeOrNull(velocityError, Vector3.length(ref.velocity)),
        relativeToParent,
      }),
    );
  }
  if (bodies.length === 0) throw new RangeError('Kein Körper konnte verglichen werden (keine Referenzdaten).');

  let maxPos = bodies[0]!;
  let maxVel = bodies[0]!;
  for (const b of bodies) {
    if (b.positionError > maxPos.positionError) maxPos = b;
    if (b.velocityError > maxVel.velocityError) maxVel = b;
  }
  return {
    bodies,
    summary: Object.freeze({
      maxPositionError: maxPos.positionError,
      maxPositionErrorBodyId: maxPos.bodyId,
      maxVelocityError: maxVel.velocityError,
      maxVelocityErrorBodyId: maxVel.bodyId,
    }),
  };
}
