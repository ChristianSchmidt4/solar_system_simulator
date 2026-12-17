import { equatorialToEcliptic } from '../../engine/src/index.js';
import type { Vec3 } from '../../engine/src/index.js';
import { vectorToScene } from './layout';

/**
 * Himmelsachsen in Szenen-Koordinaten. Der Nordpol des Himmelsäquators und der Frühlingspunkt (ICRF-x-Achse)
 * liegen in der Ekliptik-Darstellung gemäß J2000.0.
 */
export function celestialAxesScene(): { pole: Vec3; equinox: Vec3 } {
  return {
    pole: vectorToScene(equatorialToEcliptic({ x: 0, y: 0, z: 1 })),
    equinox: vectorToScene(equatorialToEcliptic({ x: 1, y: 0, z: 0 })),
  };
}
