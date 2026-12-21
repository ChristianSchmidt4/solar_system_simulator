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

/** Stern: Rektaszension und Deklination in Grad (J2000), Helligkeit im V-Band. */
export type StarRecord = [raDeg: number, decDeg: number, mag: number];

/** Sternbild mit Linienzügen aus Rektaszension und Deklination in Grad (J2000). */
export interface ConstellationRecord {
  id: string;
  name: string;
  lines: [raDeg: number, decDeg: number][][];
}

/** Richtung eines Himmelsobjekts als Einheitsvektor in Szenen-Achsen. */
export function equatorialDirectionScene(raDeg: number, decDeg: number): Vec3 {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  const cosDec = Math.cos(dec);
  return vectorToScene(equatorialToEcliptic({ x: cosDec * Math.cos(ra), y: cosDec * Math.sin(ra), z: Math.sin(dec) }));
}

/** Punktgröße in ganzen CSS-Pixeln: helle Sterne größer, schwache mindestens 2 Pixel. */
export function starPointSize(mag: number): number {
  return Math.round(Math.min(7, Math.max(2, 5.8 - 0.6 * mag)));
}

/** Helligkeit 0…1 der Punktdarstellung; schwache Sterne bleiben sichtbar. */
export function starBrightness(mag: number): number {
  return Math.min(0.9, Math.max(0.35, 0.9 - mag / 12));
}

/** Mittelpunkt eines Sternbilds als Richtung auf der Himmelskugel (Einheitsvektor). */
export function constellationDirection(lines: ConstellationRecord['lines']): Vec3 {
  const sum = { x: 0, y: 0, z: 0 };
  for (const line of lines) {
    for (const [ra, dec] of line) {
      const d = equatorialDirectionScene(ra, dec);
      sum.x += d.x;
      sum.y += d.y;
      sum.z += d.z;
    }
  }
  const length = Math.hypot(sum.x, sum.y, sum.z);
  return { x: sum.x / length, y: sum.y / length, z: sum.z / length };
}
