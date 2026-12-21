import type { Vec3 } from '../../engine/src/index.js';
import { kmToScene } from './layout';

/** Abstand der Kamera über den Radius des Beobachters hinaus, in Szenen-Einheiten (Beobachter = Fokus). */
export const OBSERVER_CLEARANCE = 1;

/** Abstand der Startkamera vor der Beobachter-Kugel: 1 km. */
export const LINE_START_CLEARANCE = kmToScene(1);

/** Länge der Strecke Beobachter → Fokus. */
export function observerLineLength(observer: Vec3, focus: Vec3): number {
  return Math.hypot(observer.x - focus.x, observer.y - focus.y, observer.z - focus.z);
}

/** Einheitsvektor vom Fokus zum Beobachter; `null`, wenn beide zusammenfallen. */
export function observerLineDirection(observer: Vec3, focus: Vec3): Vec3 | null {
  const length = observerLineLength(observer, focus);
  if (length === 0) return null;
  return {
    x: (observer.x - focus.x) / length,
    y: (observer.y - focus.y) / length,
    z: (observer.z - focus.z) / length,
  };
}

/** Startversatz vom Beobachter: knapp vor seiner Kugel, zum Fokus hin, sodass der Beobachter hinter der Kamera liegt. */
export function startLineOffset(observerRadius: number): number {
  return -(observerRadius + LINE_START_CLEARANCE);
}

/** Kameraposition: Beobachter plus `offset` entlang der Richtung. Negativ liegt zwischen Beobachter und Fokus. */
export function eyeOnObserverLine(observer: Vec3, direction: Vec3, offset: number): Vec3 {
  return {
    x: observer.x + direction.x * offset,
    y: observer.y + direction.y * offset,
    z: observer.z + direction.z * offset,
  };
}

/** Versatz einer Kameraposition entlang der Linie; Umkehrung von `eyeOnObserverLine`. */
export function lineOffsetOf(eye: Vec3, observer: Vec3, direction: Vec3): number {
  return (eye.x - observer.x) * direction.x + (eye.y - observer.y) * direction.y + (eye.z - observer.z) * direction.z;
}

/**
 * Begrenzt den Versatz auf den Bereich von „am Fokus“ (Abstand 0 zum Fokus) bis `maxDistance` vom Fokus.
 * Der Versatz wird vom Beobachter aus gemessen, der Fokus liegt bei `-length`.
 */
export function clampLineOffset(offset: number, length: number, maxDistance: number): number {
  const distance = Math.min(maxDistance, Math.max(0, length + offset));
  return distance - length;
}

/**
 * Mausrad auf der Linie: skaliert den Abstand Kamera → Fokus wie OrbitControls (`0,95^(zoomSpeed · |deltaY| / 100)`).
 * Herauszoomen startet mindestens bei `focusRadius`, sonst bliebe die Kamera direkt am Fokus stecken.
 */
export function zoomLineOffset(
  offset: number,
  length: number,
  deltaY: number,
  focusRadius: number,
  maxDistance: number,
  zoomSpeed: number,
): number {
  if (deltaY === 0) return offset;
  const step = Math.pow(0.95, zoomSpeed * Math.abs(deltaY * 0.01));
  const distance = length + offset;
  const scaled = deltaY < 0 ? distance * step : Math.max(distance, focusRadius) / step;
  return clampLineOffset(scaled - length, length, maxDistance);
}
