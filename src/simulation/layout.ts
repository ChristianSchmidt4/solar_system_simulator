import { ASTRONOMICAL_UNIT_KM } from '../../engine/src/index.js';
import type { Vec3 } from '../../engine/src/index.js';

/** Szenen-Einheiten pro AU. */
export const AU_SCALE = 100;

/** Zusätzliche Streckung der Mond-Abstände, damit Monde außerhalb ihres Planeten sichtbar sind. */
export const SATELLITE_DISTANCE_SCALE = 5;

/** Mindestabstand eines Mondes vom Planetenmittelpunkt als Vielfaches des Planeten-Darstellungsradius. */
export const SATELLITE_MIN_CLEARANCE = 1.6;

/** Mindestwinkelradius im maßstäblichen Modus (rad). Bei 1000 px Bildhöhe und 50° Sichtfeld etwa 2 px. */
export const MIN_APPARENT_RADIUS_RAD = 0.002;

export function kmToScene(km: number): number {
  return (km / ASTRONOMICAL_UNIT_KM) * AU_SCALE;
}

/**
 * Darstellungsradius eines Körpers in Szenen-Einheiten. Gestreckt: `visualRadius`. Maßstäblich: der Katalogradius,
 * mindestens aber der Radius, unter dem der Körper aus `distanceScene` den Mindestwinkel erreicht.
 */
export function displayRadius(
  body: { visualRadius: number; radiusKm?: number },
  stretched: boolean,
  distanceScene: number,
): number {
  if (stretched || body.radiusKm === undefined) return body.visualRadius;
  return Math.max(kmToScene(body.radiusKm), distanceScene * MIN_APPARENT_RADIUS_RAD);
}

/** Umkehrung von displayOffset ohne Parent-Radius: Szenen-Position in Ekliptik-km (Ursprung Baryzentrum). */
export function sceneToKm(scene: Vec3): Vec3 {
  const kmPerScene = ASTRONOMICAL_UNIT_KM / AU_SCALE;
  return { x: scene.x * kmPerScene, y: -scene.z * kmPerScene, z: scene.y * kmPerScene };
}

/** Richtungsvektor (ohne Skalierung) in Szenen-Achsen; gleiche Achsenabbildung wie `displayOffset`. */
export function vectorToScene(v: Vec3): Vec3 {
  return { x: v.x, y: v.z, z: -v.y };
}

/**
 * Szenen-Versatz eines Körpers relativ zu seinem Eltern-Körper aus dem Relativvektor in km.
 * Ohne `parentVisualRadius` (Planeten, Sonne) maßstäblich. Mit `parentVisualRadius` (Monde) wird die
 * Richtung beibehalten und der Abstand zur Lesbarkeit vergrößert; die Reihenfolge der Monde bleibt erhalten.
 */
export function displayOffset(relativeKm: Vec3, parentVisualRadius?: number): Vec3 {
  if (parentVisualRadius === undefined) {
    return { x: kmToScene(relativeKm.x), y: kmToScene(relativeKm.z), z: -kmToScene(relativeKm.y) };
  }
  const distanceKm = Math.hypot(relativeKm.x, relativeKm.y, relativeKm.z);
  if (distanceKm === 0) return { x: 0, y: 0, z: 0 };
  const distance = parentVisualRadius * SATELLITE_MIN_CLEARANCE + kmToScene(distanceKm) * SATELLITE_DISTANCE_SCALE;
  const factor = distance / distanceKm;
  return { x: relativeKm.x * factor, y: relativeKm.z * factor, z: -relativeKm.y * factor };
}
