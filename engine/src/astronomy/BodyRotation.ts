import type { Vec3 } from '../math/Vector3.js';
import type { BodyRotation } from '../models/CelestialBody.js';
import type { Epoch } from '../time/Epoch.js';

/** Mittlere Schiefe der Ekliptik bei J2000.0 (IAU 1976): 84381.448 Bogensekunden. */
const OBLIQUITY_J2000_RAD = (84381.448 / 3600) * (Math.PI / 180);

/** Einheitsvektor der Polrichtung in Ekliptik J2000 (ICRF-Äquatorkoordinaten werden gedreht). */
export function rotationAxisEcliptic(rotation: BodyRotation): Vec3 {
  const ra = (rotation.poleRaDeg * Math.PI) / 180;
  const dec = (rotation.poleDecDeg * Math.PI) / 180;
  const x = Math.cos(dec) * Math.cos(ra);
  const yEq = Math.cos(dec) * Math.sin(ra);
  const zEq = Math.sin(dec);
  const c = Math.cos(OBLIQUITY_J2000_RAD);
  const s = Math.sin(OBLIQUITY_J2000_RAD);
  return { x, y: c * yEq + s * zEq, z: -s * yEq + c * zEq };
}

/**
 * Drehwinkel (rad, 0 bis 2π) um die Polachse zur Ephemeridenzeit. Die Phase ist bei J2000.0 null,
 * der Meridian-Offset (W₀) ist nicht modelliert. Bei rückläufiger Rotation nimmt der Winkel ab.
 */
export function spinAngleRad(rotation: BodyRotation, epoch: Epoch): number {
  const turns = epoch.tdbSecondsSinceJ2000 / (rotation.periodHours * 3600);
  return 2 * Math.PI * (turns - Math.floor(turns));
}
