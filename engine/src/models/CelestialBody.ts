import type { StateVector } from './StateVector.js';

/**
 * Siderische Eigenrotation. Die Polrichtung gilt für J2000.0 (ICRF, Äquatorkoordinaten).
 * Eine negative Periode bedeutet rückläufige Rotation bezüglich dieses Nordpols.
 */
export interface BodyRotation {
  /** Siderische Rotationsperiode in Stunden (negativ bei rückläufiger Rotation). */
  readonly periodHours: number;
  /** Rektaszension des Nordpols in Grad. */
  readonly poleRaDeg: number;
  /** Deklination des Nordpols in Grad (−90 bis 90). */
  readonly poleDecDeg: number;
  /** Meridian-Offset W₀ bei J2000.0 in Grad (IAU). Fehlt, wenn nicht bekannt. */
  readonly w0Deg?: number;
  /** Herkunft der Rotations- und Polangaben. */
  readonly source: string;
}

/**
 * Statische Beschreibung eines Himmelskörpers im Katalog.
 * `gm` ist `null`, wenn kein zuverlässiger Wert bekannt ist. Das wird nie stillschweigend ersetzt,
 * sondern in der Simulation über `MissingGmPolicy` ausdrücklich behandelt.
 */
export interface CelestialBodyDefinition {
  /** Horizons-ID (COMMAND), z. B. "399". */
  readonly id: string;
  readonly name: string;
  /** Gravitationsparameter in km³/s², oder `null` wenn unbekannt. */
  readonly gm: number | null;
  /** Herkunft des GM-Werts bzw. Begründung, warum er fehlt. */
  readonly gmSource: string;
  /** Mittlerer Radius in km (informativ, geht nicht in die Dynamik ein). */
  readonly radiusKm?: number;
  /** Mittlere Bahnhalbachse in km relativ zum Eltern-Körper (informativ, nur für Darstellung und Sortierung). */
  readonly semiMajorAxisKm?: number;
  /** Horizons-ID des übergeordneten Körpers. */
  readonly parentId?: string;
  /** Eigenrotation; fehlt, wenn keine Daten vorliegen. */
  readonly rotation?: BodyRotation;
}

/**
 * - `known`: GM stammt aus dem Katalog und wirkt als Quelle der Gravitation.
 * - `test-particle`: GM ist unbekannt, der Körper wird mit GM = 0 simuliert. Er spürt
 *   die Gravitation der anderen, übt aber selbst keine aus.
 */
export type GmStatus = 'known' | 'test-particle';

/** Körper in einer laufenden Simulation (GM garantiert endlich und ≥ 0). */
export interface CelestialBody {
  readonly id: string;
  readonly name: string;
  /** km³/s² */
  readonly gm: number;
  readonly gmStatus: GmStatus;
  readonly radiusKm?: number;
  readonly parentId?: string;
}

/** Körper samt aktuellem Zustand. */
export interface CelestialBodyState extends CelestialBody, StateVector {}
