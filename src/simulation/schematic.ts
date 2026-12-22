import { ASTRONOMICAL_UNIT_KM } from '../../engine/src/index.js';
import type { Vec3 } from '../../engine/src/index.js';
import { formatDistance } from './format';
import { AU_SCALE, kmToScene } from './layout';


export interface Point2 {
  readonly x: number;
  readonly y: number;
}

/** Gesamtbreite des Schema-Ausschnitts in km, als Text mit der allgemeinen Entfernungsformatierung. */
export function formatSchematicScale(halfExtent: number): string {
  const widthKm = ((2 * halfExtent) / AU_SCALE) * ASTRONOMICAL_UNIT_KM;
  return `Breite ${formatDistance(widthKm)}`;
}

/** Unterhalb dieser Länge hat die Blickrichtung in der Ebene keine verlässliche Richtung. */
const MIN_PLANAR_FORWARD = 1e-9;

/** Mindestgröße eines Körpers im Schema in Pixeln (Radius). Kleinere Körper werden darauf vergrößert. */
export const MIN_SCHEMATIC_RADIUS_PX = 3;

/** Kantenlänge des Schema-Fensters in CSS-Pixeln (quadratisch). */
export const PANEL_SIZE_PX = 260;

/** Abstand des Schema-Fensters zum oberen Fensterrand in CSS-Pixeln. */
export const PANEL_MARGIN_PX = 16;

/** Halbe Kantenlänge des Standard-Ausschnitts in Szenen-Einheiten um die Sonne (5500 = 55 AU, Pluto-Aphel ca. 49 AU). */
export const SCHEMATIC_HALF_EXTENT = 5500;

/**
 * Zoomgrenzen des Schema-Fensters als halbe Kantenlänge in Szenen-Einheiten. Eng: Die Breite entspricht 1 Mio. km,
 * damit die Entfernung Erde–Mond (ca. 0,4 Mio. km) mit Luft im Fenster liegt. Weit: 200 AU Breite, alle Körper.
 */
export const SCHEMATIC_MIN_HALF_EXTENT = kmToScene(500_000);
export const SCHEMATIC_MAX_HALF_EXTENT = 10000;

/** Randabstand beim Einpassen von Beobachter und Fokus, relativ zur Distanz. */
export const SCHEMATIC_FIT_MARGIN = 1.1;

/**
 * Halbe Kantenlänge, bei der Beobachter und Fokus im Fenster liegen. Das Fenster ist auf den Beobachter zentriert,
 * daher zählt der größere Achsabstand in der Ekliptik. Begrenzt auf die Zoomgrenzen.
 */
export function fitHalfExtent(observer: Vec3, focus: Vec3): number {
  const reach = Math.max(Math.abs(focus.x - observer.x), Math.abs(focus.z - observer.z));
  const wanted = reach * SCHEMATIC_FIT_MARGIN;
  return Math.min(SCHEMATIC_MAX_HALF_EXTENT, Math.max(SCHEMATIC_MIN_HALF_EXTENT, wanted));
}

/** Schieberposition 0…1 zu halber Kantenlänge; logarithmisch, rechts ist näher heran. */
export function halfExtentFromSlider(position: number): number {
  const clamped = Math.min(1, Math.max(0, position));
  return SCHEMATIC_MAX_HALF_EXTENT * (SCHEMATIC_MIN_HALF_EXTENT / SCHEMATIC_MAX_HALF_EXTENT) ** clamped;
}

/** Umkehrung von `halfExtentFromSlider`. */
export function sliderFromHalfExtent(halfExtent: number): number {
  const clamped = Math.min(SCHEMATIC_MAX_HALF_EXTENT, Math.max(SCHEMATIC_MIN_HALF_EXTENT, halfExtent));
  return Math.log(SCHEMATIC_MAX_HALF_EXTENT / clamped) / Math.log(SCHEMATIC_MAX_HALF_EXTENT / SCHEMATIC_MIN_HALF_EXTENT);
}

export interface PanelRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Position des Schema-Fensters: oben, horizontal mittig. */
export function panelRect(viewportWidth: number): PanelRect {
  return {
    left: (viewportWidth - PANEL_SIZE_PX) / 2,
    top: PANEL_MARGIN_PX,
    width: PANEL_SIZE_PX,
    height: PANEL_SIZE_PX,
  };
}

export function isInPanel(x: number, y: number, rect: PanelRect): boolean {
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height;
}

/** Radius eines Körpers im Schema: maßstäblich, aber mindestens `MIN_SCHEMATIC_RADIUS_PX` groß. */
export function schematicRadius(radius: number, halfHeight: number, viewportHeightPx: number): number {
  return Math.max(radius, (2 * halfHeight * MIN_SCHEMATIC_RADIUS_PX) / viewportHeightPx);
}

/** Alpha entlang des Sichtkegels: `peak` am Standort, linear abnehmend, null ab `length`. */
export function fadeAlpha(distance: number, length: number, peak: number): number {
  return peak * Math.min(1, Math.max(0, 1 - distance / length));
}

/** Horizontaler halber Öffnungswinkel (rad) aus dem vertikalen Blickwinkel (Grad) und dem Seitenverhältnis. */
export function horizontalHalfAngle(verticalFovDeg: number, aspect: number): number {
  const verticalHalf = (verticalFovDeg * Math.PI) / 360;
  return Math.atan(Math.tan(verticalHalf) * aspect);
}

/** Projektion auf die Ekliptik: Szenen-X und Szenen-Z (die Ekliptik liegt in der Szenen-Ebene Y = 0). */
export function projectToEcliptic(v: Vec3): Point2 {
  return { x: v.x, y: v.z };
}

/**
 * Bogen mit Radius `radius` um den Standort, über das Sichtfeld (±`halfAngle` um die Blickrichtung), `steps` Segmente.
 * `null`, wenn die Blickrichtung senkrecht zur Ebene steht.
 */
export function arcPoints(
  center: Point2,
  forward: Point2,
  halfAngle: number,
  radius: number,
  steps: number,
): readonly Point2[] | null {
  const norm = Math.hypot(forward.x, forward.y);
  if (norm < MIN_PLANAR_FORWARD) return null;
  const base = Math.atan2(forward.y, forward.x);
  const points: Point2[] = [];
  for (let k = 0; k <= steps; k++) {
    const angle = base - halfAngle + (2 * halfAngle * k) / steps;
    points.push({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) });
  }
  return points;
}

/**
 * Die beiden Ränder des Sichtfelds in der Ebene, jeweils `length` vom Standort entfernt. Der Strahl ist offen,
 * es gibt keine Abschlusskante. `null`, wenn die Blickrichtung senkrecht zur Ebene steht.
 */
export function frustumEdges(
  eye: Point2,
  forward: Point2,
  halfAngle: number,
  length: number,
): readonly [Point2, Point2] | null {
  const norm = Math.hypot(forward.x, forward.y);
  if (norm < MIN_PLANAR_FORWARD) return null;
  const fx = forward.x / norm;
  const fy = forward.y / norm;
  const cos = Math.cos(halfAngle);
  const sin = Math.sin(halfAngle);
  const leftX = fx * cos - fy * sin;
  const leftY = fx * sin + fy * cos;
  const rightX = fx * cos + fy * sin;
  const rightY = -fx * sin + fy * cos;
  return [
    { x: eye.x + leftX * length, y: eye.y + leftY * length },
    { x: eye.x + rightX * length, y: eye.y + rightY * length },
  ];
}
