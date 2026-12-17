import type { AccelerationFunction, Integrator, IntegratorState } from './Integrator.js';

/**
 * Klassisches Runge-Kutta-Verfahren 4. Ordnung für das System ẋ = v, v̇ = a(x).
 * Höhere lokale Genauigkeit als Velocity Verlet, aber nicht symplektisch: die Energie driftet bei
 * langen Läufen systematisch. Vier Kraftauswertungen pro Schritt (die erste wird wiederverwendet,
 * wenn sie bereits vorliegt).
 */
export class RungeKutta4 implements Integrator {
  readonly type = 'rk4' as const;
  readonly forceEvaluationsPerStep = 4;

  private size = 0;
  private xTemp = new Float64Array(0);
  private k2x = new Float64Array(0);
  private k3x = new Float64Array(0);
  private k4x = new Float64Array(0);
  private k2v = new Float64Array(0);
  private k3v = new Float64Array(0);
  private k4v = new Float64Array(0);

  step(state: IntegratorState, dt: number, acceleration: AccelerationFunction): void {
    const { positions: x, velocities: v, accelerations: k1v } = state;
    const n = x.length;
    this.ensureCapacity(n);
    const { xTemp, k2x, k3x, k4x, k2v, k3v, k4v } = this;
    const half = 0.5 * dt;

    if (!state.accelerationsValid) acceleration(x, k1v);

    // Stufe 2: Mittelpunkt mit Steigung k1 (k1x = v)
    for (let k = 0; k < n; k++) {
      xTemp[k] = x[k]! + v[k]! * half;
      k2x[k] = v[k]! + k1v[k]! * half;
    }
    acceleration(xTemp, k2v);

    // Stufe 3: Mittelpunkt mit Steigung k2
    for (let k = 0; k < n; k++) {
      xTemp[k] = x[k]! + k2x[k]! * half;
      k3x[k] = v[k]! + k2v[k]! * half;
    }
    acceleration(xTemp, k3v);

    // Stufe 4: Endpunkt mit Steigung k3
    for (let k = 0; k < n; k++) {
      xTemp[k] = x[k]! + k3x[k]! * dt;
      k4x[k] = v[k]! + k3v[k]! * dt;
    }
    acceleration(xTemp, k4v);

    const sixth = dt / 6;
    for (let k = 0; k < n; k++) {
      x[k] = x[k]! + sixth * (v[k]! + 2 * k2x[k]! + 2 * k3x[k]! + k4x[k]!);
      v[k] = v[k]! + sixth * (k1v[k]! + 2 * k2v[k]! + 2 * k3v[k]! + k4v[k]!);
    }
    state.accelerationsValid = false;
  }

  private ensureCapacity(n: number): void {
    if (this.size === n) return;
    this.size = n;
    this.xTemp = new Float64Array(n);
    this.k2x = new Float64Array(n);
    this.k3x = new Float64Array(n);
    this.k4x = new Float64Array(n);
    this.k2v = new Float64Array(n);
    this.k3v = new Float64Array(n);
    this.k4v = new Float64Array(n);
  }
}
