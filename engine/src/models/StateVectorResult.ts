import type { Epoch } from '../time/Epoch.js';
import type { BodyStateVector } from './StateVector.js';

/** Zustandsvektor samt Zeitinformation, wie ihn Horizons geliefert hat. */
export interface HorizonsStateVector extends BodyStateVector {
  /** Angefragter Zeitpunkt (TDB). Der Zustand gilt exakt für diesen Zeitpunkt. */
  readonly epoch: Epoch;
  /** Von Horizons zurückgegebenes Julianisches Datum (TDB), auf 1e-9 Tage gerundet ausgegeben. */
  readonly returnedJulianDateTdb: number;
  /** Zielname laut Horizons, z. B. "Earth (399)". */
  readonly targetName?: string;
}
