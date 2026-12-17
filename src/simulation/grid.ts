import { kmToScene } from './layout';

/** Feinste und gröbste Rasterstufe als Zehnerpotenz in km (10^5 km bis 10^11 km). */
export const GRID_MIN_POWER = 5;
export const GRID_MAX_POWER = 11;

/** Linien je Richtung und Seite, gemessen in Rasterabständen vom Blickziel aus. */
export const GRID_LINES_PER_SIDE = 120;

/** Bildschirmabstand in Pixeln: ab FADE_IN_START_PX blendet eine Stufe ein, ab FADE_OUT_END_PX ist sie weg. */
const FADE_IN_START_PX = 20;
const FULL_START_PX = 60;
const FULL_END_PX = 500;
const FADE_OUT_END_PX = 1000;

export interface GridLevel {
  power: number;
  opacity: number;
}

export function gridSpacingKm(power: number): number {
  return 10 ** power;
}

export function snapToGrid(value: number, spacing: number): number {
  return Math.round(value / spacing) * spacing;
}

export function pixelsPerSceneUnit(distance: number, viewportHeight: number, fovDeg: number): number {
  const visibleHeight = 2 * distance * Math.tan((fovDeg * Math.PI) / 360);
  return viewportHeight / visibleHeight;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function gridLevelOpacity(pixelSpacing: number): number {
  return (
    smoothstep(FADE_IN_START_PX, FULL_START_PX, pixelSpacing) *
    (1 - smoothstep(FULL_END_PX, FADE_OUT_END_PX, pixelSpacing))
  );
}

/** Sichtbare Rasterstufen aufsteigend nach Abstand, mit Deckkraft zwischen 0 und 1. */
export function activeGridLevels(distance: number, viewportHeight: number, fovDeg: number): GridLevel[] {
  const scale = pixelsPerSceneUnit(distance, viewportHeight, fovDeg);
  const levels: GridLevel[] = [];
  for (let power = GRID_MIN_POWER; power <= GRID_MAX_POWER; power++) {
    const opacity = gridLevelOpacity(kmToScene(gridSpacingKm(power)) * scale);
    if (opacity > 0) levels.push({ power, opacity });
  }
  return levels;
}
