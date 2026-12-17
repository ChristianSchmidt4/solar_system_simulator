import type { Integrator, IntegratorType } from './Integrator.js';
import { RungeKutta4 } from './RungeKutta4.js';
import { VelocityVerlet } from './VelocityVerlet.js';

export function createIntegrator(type: IntegratorType): Integrator {
  switch (type) {
    case 'velocity-verlet':
      return new VelocityVerlet();
    case 'rk4':
      return new RungeKutta4();
    default:
      throw new RangeError(`Unbekannter Integrator: ${String(type)}`);
  }
}
