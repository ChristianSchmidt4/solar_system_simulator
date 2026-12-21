import type { Vec3 } from '../../engine/src/index.js';

/** Abstand der Kamera über den Radius des Beobachters hinaus, in Szenen-Einheiten. */
export const OBSERVER_CLEARANCE = 1;

/**
 * Abstand der Kamera vom Fokus, bei dem sie zwischen Beobachter und Fokus liegt und `OBSERVER_CLEARANCE`
 * plus Beobachter-Radius vom Beobachter entfernt ist.
 */
export function initialFocusDistance(observer: Vec3, focus: Vec3, observerRadius: number): number {
  const length = Math.hypot(observer.x - focus.x, observer.y - focus.y, observer.z - focus.z);
  return length - observerRadius - OBSERVER_CLEARANCE;
}

/**
 * Kameraposition auf der Linie Fokus → Beobachter, `distanceFromFocus` vom Fokus entfernt. Positive Werte liegen
 * zwischen den beiden Körpern, größere dahinter. `null`, wenn Beobachter und Fokus zusammenfallen.
 */
export function cameraOnObserverLine(observer: Vec3, focus: Vec3, distanceFromFocus: number): Vec3 | null {
  const dx = observer.x - focus.x;
  const dy = observer.y - focus.y;
  const dz = observer.z - focus.z;
  const length = Math.hypot(dx, dy, dz);
  if (length === 0) return null;
  const scale = distanceFromFocus / length;
  return { x: focus.x + dx * scale, y: focus.y + dy * scale, z: focus.z + dz * scale };
}
