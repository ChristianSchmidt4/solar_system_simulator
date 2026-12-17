import type { AccelerationFunction, Integrator, IntegratorState } from './Integrator.js';

/**
 * Velocity Verlet (Kick-Drift-Kick-Form), symplektisch und zeitumkehrbar, Ordnung 2.
 *
 *   v(t+h/2) = v(t)   + a(t)·h/2
 *   x(t+h)   = x(t)   + v(t+h/2)·h
 *   v(t+h)   = v(t+h/2) + a(t+h)·h/2
 *
 * Pro Schritt wird die Beschleunigung nur einmal neu berechnet; `a(t+h)` wird für den nächsten
 * Schritt wiederverwendet. Die Energiefehler bleiben bei fester Schrittweite beschränkt
 * (oszillieren), statt linear zu driften. Für Schrittweiten, die Bahnperioden nicht auflösen,
 * gilt das nicht.
 */
export class VelocityVerlet implements Integrator {
  readonly type = 'velocity-verlet' as const;
  readonly forceEvaluationsPerStep = 1;

  step(state: IntegratorState, dt: number, acceleration: AccelerationFunction): void {
    const { positions: x, velocities: v, accelerations: a } = state;
    const n = x.length;
    const half = 0.5 * dt;

    if (!state.accelerationsValid) {
      acceleration(x, a);
      state.accelerationsValid = true;
    }
    for (let k = 0; k < n; k++) {
      v[k] = v[k]! + a[k]! * half;
      x[k] = x[k]! + v[k]! * dt;
    }
    acceleration(x, a);
    for (let k = 0; k < n; k++) {
      v[k] = v[k]! + a[k]! * half;
    }
  }
}
