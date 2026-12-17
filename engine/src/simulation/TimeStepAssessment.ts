import { Vector3 } from '../math/Vector3.js';

/** Eingabe der Bewertung: Körper mit Elternbeziehung. Arrays sind flach (x0,y0,z0,x1,…). */
export interface AssessmentBody {
  readonly id: string;
  readonly name: string;
  readonly gm: number;
  readonly parentId?: string;
}

export interface OrbitTimescale {
  readonly bodyId: string;
  readonly name: string;
  readonly parentId: string;
  /** Keplersche Umlaufdauer aus dem aktuellen Relativzustand (Zweikörper-Näherung), in Sekunden. */
  readonly periodSeconds: number;
  readonly stepsPerOrbit: number;
  /** Bahnexzentrizität aus dem aktuellen Relativzustand (Zweikörper-Näherung), dimensionslos. */
  readonly eccentricity: number;
}

/**
 * Ergebnis einer heuristischen Zeitschrittprüfung.
 * `withinGuidelines === true` ist KEINE Genauigkeitsgarantie, es bedeutet nur, dass kein Körper
 * die Richtlinie "Mindestzahl Schritte pro Umlauf" verletzt. Dominante Fehlerquellen wie hohe
 * Exzentrizität (Periapsis-Durchgänge), enge Begegnungen oder die Dauer des Laufs werden nicht erfasst.
 */
export interface TimeStepAssessment {
  readonly timeStepSeconds: number;
  readonly minStepsPerOrbit: number;
  readonly withinGuidelines: boolean;
  /** Kürzeste Umlaufdauer aller gebundenen Körper relativ zu ihrem Eltern-Körper (undefined, wenn keine bestimmbar). */
  readonly shortestPeriod?: OrbitTimescale;
  /** Alle Körper, die die Richtlinie verletzen, kürzeste Umlaufdauer zuerst. */
  readonly violations: readonly OrbitTimescale[];
  readonly warnings: readonly string[];
}

/**
 * Schätzt anhand des aktuellen Zustands die Umlaufdauer jedes Körpers um seinen Eltern-Körper
 * (aus der Vis-viva-Gleichung, Zweikörper-Näherung mit μ = GM_Eltern + GM_Körper) und vergleicht sie
 * mit dem Zeitschritt.
 */
export function assessTimeStep(
  bodies: readonly AssessmentBody[],
  positions: Float64Array,
  velocities: Float64Array,
  timeStepSeconds: number,
  minStepsPerOrbit: number,
): TimeStepAssessment {
  const indexById = new Map<string, number>();
  bodies.forEach((b, i) => indexById.set(b.id, i));

  const timescales: OrbitTimescale[] = [];
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i]!;
    if (body.parentId === undefined) continue;
    const p = indexById.get(body.parentId);
    if (p === undefined) continue;
    const parent = bodies[p]!;
    const mu = parent.gm + body.gm;
    if (!(mu > 0)) continue;

    const i3 = 3 * i;
    const p3 = 3 * p;
    const relPosition = {
      x: positions[i3]! - positions[p3]!,
      y: positions[i3 + 1]! - positions[p3 + 1]!,
      z: positions[i3 + 2]! - positions[p3 + 2]!,
    };
    const relVelocity = {
      x: velocities[i3]! - velocities[p3]!,
      y: velocities[i3 + 1]! - velocities[p3 + 1]!,
      z: velocities[i3 + 2]! - velocities[p3 + 2]!,
    };
    const r = Vector3.length(relPosition);
    const v2 = Vector3.lengthSquared(relVelocity);
    const inverseA = 2 / r - v2 / mu;
    if (!(inverseA > 0) || !Number.isFinite(inverseA)) continue;
    const a = 1 / inverseA;
    const period = 2 * Math.PI * Math.sqrt((a * a * a) / mu);
    const eccentricityVector = Vector3.scale(
      Vector3.subtract(
        Vector3.scale(relPosition, v2 - mu / r),
        Vector3.scale(relVelocity, Vector3.dot(relPosition, relVelocity)),
      ),
      1 / mu,
    );
    timescales.push({
      bodyId: body.id,
      name: body.name,
      parentId: body.parentId,
      periodSeconds: period,
      stepsPerOrbit: period / timeStepSeconds,
      eccentricity: Vector3.length(eccentricityVector),
    });
  }
  timescales.sort((x, y) => x.periodSeconds - y.periodSeconds);

  const violations = timescales.filter((t) => t.stepsPerOrbit < minStepsPerOrbit);
  const warnings = violations.map(
    (t) =>
      `${t.name} (${t.bodyId}) umläuft ${t.parentId} in ${t.periodSeconds.toFixed(0)} s: nur ` +
      `${t.stepsPerOrbit.toFixed(1)} Schritte pro Umlauf (Richtwert ≥ ${minStepsPerOrbit}).`,
  );
  return Object.freeze({
    timeStepSeconds,
    minStepsPerOrbit,
    withinGuidelines: violations.length === 0,
    shortestPeriod: timescales[0],
    violations,
    warnings,
  });
}
