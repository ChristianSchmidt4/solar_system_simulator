/**
 * Beschleunigungsfunktion: berechnet aus den Positionen (km, flach x0,y0,z0,x1,…) die
 * Beschleunigungen (km/s²) in `out`. Reine Funktion der Positionen (keine Geschwindigkeitsabhängigkeit).
 */
export type AccelerationFunction = (positions: Float64Array, out: Float64Array) => void;

export type IntegratorType = 'velocity-verlet' | 'rk4';

/**
 * Veränderlicher Rechenzustand eines Integrationslaufs (flache Float64Array, keine Allokation je Schritt).
 * `accelerations` ist nur gültig, wenn `accelerationsValid` gesetzt ist. Wer Positionen von außen ändert,
 * muss {@link invalidateAccelerations} aufrufen.
 */
export class IntegratorState {
  readonly count: number;
  readonly positions: Float64Array;
  readonly velocities: Float64Array;
  readonly accelerations: Float64Array;
  accelerationsValid = false;

  constructor(count: number) {
    this.count = count;
    this.positions = new Float64Array(3 * count);
    this.velocities = new Float64Array(3 * count);
    this.accelerations = new Float64Array(3 * count);
  }

  invalidateAccelerations(): void {
    this.accelerationsValid = false;
  }
}

/**
 * Gemeinsame Schnittstelle der Zeitintegratoren. Ein Schritt darf negativ sein (Rückwärtsrechnung).
 * Implementierungen sind deterministisch und verwenden nach der ersten Nutzung keine neuen Allokationen.
 */
export interface Integrator {
  readonly type: IntegratorType;
  /** Anzahl der Auswertungen der Beschleunigungsfunktion pro Schritt (im eingeschwungenen Zustand). */
  readonly forceEvaluationsPerStep: number;
  /** Schreibt den Zustand nach `dt` Sekunden in `state` zurück. */
  step(state: IntegratorState, dt: number, acceleration: AccelerationFunction): void;
}
