import { Vector3 } from '../math/Vector3.js';
import type { Vec3 } from '../math/Vector3.js';
import type { BodyRotation } from '../models/CelestialBody.js';
import type { Epoch } from '../time/Epoch.js';

/** Mittlere Schiefe der Ekliptik bei J2000.0 (IAU 1976): 84381.448 Bogensekunden. */
const OBLIQUITY_J2000_RAD = (84381.448 / 3600) * (Math.PI / 180);

/** Einheitsvektor der Polrichtung in Ekliptik J2000 (ICRF-Äquatorkoordinaten werden gedreht). */
export function rotationAxisEcliptic(rotation: BodyRotation): Vec3 {
  const ra = (rotation.poleRaDeg * Math.PI) / 180;
  const dec = (rotation.poleDecDeg * Math.PI) / 180;
  return equatorialToEcliptic({
    x: Math.cos(dec) * Math.cos(ra),
    y: Math.cos(dec) * Math.sin(ra),
    z: Math.sin(dec),
  });
}

/**
 * Einheitsvektor der tatsächlichen Drehachse in Ekliptik J2000. Bei rückläufiger Rotation zeigt er
 * entgegen der Polrichtung (IAU-Konvention: der Pol folgt der Rechte-Hand-Regel).
 */
export function spinAxisEcliptic(rotation: BodyRotation): Vec3 {
  const axis = rotationAxisEcliptic(rotation);
  const sign = rotation.periodHours < 0 ? -1 : 1;
  return { x: sign * axis.x, y: sign * axis.y, z: sign * axis.z };
}

/** Winkel (rad, 0 bis π) zwischen zwei Richtungen. */
export function angleBetweenRad(a: Vec3, b: Vec3): number {
  const cos = Vector3.dot(a, b) / (Vector3.length(a) * Vector3.length(b));
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

/**
 * Einheitsvektor des aufsteigenden Knotens des Körperäquators auf dem Äquator J2000 (Ekliptik J2000).
 * Von hier aus zählt W₀ (IAU-Konvention). Der Knoten liegt senkrecht zur Polrichtung und zur ICRF-Polachse.
 */
export function rotationNodeEcliptic(rotation: BodyRotation): Vec3 {
  const ra = (rotation.poleRaDeg * Math.PI) / 180;
  return equatorialToEcliptic({ x: -Math.sin(ra), y: Math.cos(ra), z: 0 });
}

/**
 * Meridianwinkel (rad, 0 bis 2π) des Nullmeridians zur Ephemeridenzeit: W = W₀ + Eigenrotation.
 * Fehlt W₀, wird 0 angenommen, der Nullmeridian ist dann nur bis auf diesen Offset bestimmt.
 */
export function primeMeridianAngleRad(rotation: BodyRotation, epoch: Epoch): number {
  const w = ((rotation.w0Deg ?? 0) * Math.PI) / 180 + spinAngleRad(rotation, epoch);
  return w - 2 * Math.PI * Math.floor(w / (2 * Math.PI));
}

/**
 * Drehwinkel (rad, 0 bis 2π) um die Polachse zur Ephemeridenzeit. Die Phase ist bei J2000.0 null,
 * W₀ kommt in `primeMeridianAngleRad` hinzu. Bei rückläufiger Rotation nimmt der Winkel ab.
 */
export function spinAngleRad(rotation: BodyRotation, epoch: Epoch): number {
  const turns = epoch.tdbSecondsSinceJ2000 / (rotation.periodHours * 3600);
  return 2 * Math.PI * (turns - Math.floor(turns));
}

/** Dreht einen Vektor aus dem ICRF-Äquatorsystem J2000.0 in die Ekliptik J2000.0. */
export function equatorialToEcliptic(v: Vec3): Vec3 {
  const c = Math.cos(OBLIQUITY_J2000_RAD);
  const s = Math.sin(OBLIQUITY_J2000_RAD);
  return { x: v.x, y: c * v.y + s * v.z, z: -s * v.y + c * v.z };
}
