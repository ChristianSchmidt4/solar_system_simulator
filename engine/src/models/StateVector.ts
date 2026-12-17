import type { Vec3 } from '../math/Vector3.js';

/**
 * Zustand eines Körpers im baryzentrischen Ekliptik-J2000-System.
 * Position in km, Geschwindigkeit in km/s.
 */
export interface StateVector {
  readonly position: Vec3;
  readonly velocity: Vec3;
}

/** Zustandsvektor mit Körperkennung (Horizons-ID). */
export interface BodyStateVector extends StateVector {
  readonly bodyId: string;
}
