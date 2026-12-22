import { ASTRONOMICAL_UNIT_KM } from '../../engine/src/index.js';
import type { Vec3 } from '../../engine/src/index.js';

/** Szenen-Einheiten pro AU. */
export const AU_SCALE = 100;

/** Gemeinsamer Größenfaktor aller Körper. 1 = Originalgröße. */
export const DISPLAY_SCALE_DEFAULT = 1;
export const DISPLAY_SCALE_MIN = 0.1;
export const DISPLAY_SCALE_MAX = 10;

/** Abstand des Schiebereglers (Zehnerlogarithmus) von 0, unterhalb dessen er auf 1 einrastet. */
const DISPLAY_SCALE_SNAP = 0.02;

/** Unter diesem Winkelradius (rad) wird ein Körper als fester Punkt gezeichnet statt als Kugel. Bei 1000 px Höhe und 50° etwa 2 px. */
export const POINT_MARKER_MAX_RADIUS_RAD = 0.002;

export function kmToScene(km: number): number {
  return (km / ASTRONOMICAL_UNIT_KM) * AU_SCALE;
}

/** Darstellungsradius in Szenen-Einheiten: Katalogradius mal gemeinsamer Faktor, für alle Körper gleich. */
export function displayRadius(body: { visualRadius: number; radiusKm?: number }, scale: number): number {
  const base = body.radiusKm === undefined ? body.visualRadius : kmToScene(body.radiusKm);
  return base * scale;
}

/** Nahe Schnittebene der Kamera ohne Beobachter, in km. */
export const CAMERA_NEAR_KM = 100000;

/** Nahe Schnittebene mit Beobachter, in Vielfachen seines Anzeige-Radius. */
export const OBSERVER_NEAR_RADII = 4;

/** Nahe Schnittebene in Szenen-Einheiten; `observerRadius` ist der Anzeige-Radius des Beobachters, `null` ohne Beobachter. */
export function cameraNearScene(observerRadius: number | null): number {
  return observerRadius === null ? kmToScene(CAMERA_NEAR_KM) : OBSERVER_NEAR_RADII * observerRadius;
}

/** Ob der Körper als Punkt gezeichnet wird: seine Kugel erschiene kleiner als `POINT_MARKER_MAX_RADIUS_RAD`. */
export function showsPointMarker(radiusScene: number, distanceScene: number): boolean {
  return radiusScene < distanceScene * POINT_MARKER_MAX_RADIUS_RAD;
}

/** Rastet den Zehnerlogarithmus des Schiebereglers nahe 0 auf genau 0 (Faktor 1) ein. */
export function snapScaleExponent(exponent: number): number {
  return Math.abs(exponent) < DISPLAY_SCALE_SNAP ? 0 : exponent;
}

export function scaleFromSliderExponent(exponent: number): number {
  return 10 ** snapScaleExponent(exponent);
}

export function sliderExponentFromScale(scale: number): number {
  return Math.log10(scale);
}

/** Umkehrung von displayOffset: Szenen-Position in Ekliptik-km (Ursprung Baryzentrum). */
export function sceneToKm(scene: Vec3): Vec3 {
  const kmPerScene = ASTRONOMICAL_UNIT_KM / AU_SCALE;
  return { x: scene.x * kmPerScene, y: -scene.z * kmPerScene, z: scene.y * kmPerScene };
}

/** Richtungsvektor (ohne Skalierung) in Szenen-Achsen; gleiche Achsenabbildung wie `displayOffset`. */
export function vectorToScene(v: Vec3): Vec3 {
  return { x: v.x, y: v.z, z: -v.y };
}

/** Szenen-Position eines Körpers relativ zu seinem Eltern-Körper aus dem Relativvektor in km, maßstäblich. */
export function displayOffset(relativeKm: Vec3): Vec3 {
  return { x: kmToScene(relativeKm.x), y: kmToScene(relativeKm.z), z: -kmToScene(relativeKm.y) };
}
