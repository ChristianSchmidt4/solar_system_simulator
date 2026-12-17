import { describe, expect, it } from 'vitest';
import {
  GRID_MAX_POWER,
  GRID_MIN_POWER,
  activeGridLevels,
  gridLevelOpacity,
  gridSpacingKm,
  pixelsPerSceneUnit,
  snapToGrid,
} from '../src/simulation/grid';
import { kmToScene } from '../src/simulation/layout';

const HEIGHT = 1000;
const FOV = 50;

function distanceForSpacingPx(power: number, pixels: number): number {
  const spacingScene = kmToScene(gridSpacingKm(power));
  const visibleHeight = (spacingScene * HEIGHT) / pixels;
  return visibleHeight / (2 * Math.tan((FOV * Math.PI) / 360));
}

describe('gridSpacingKm', () => {
  it('liefert Zehnerpotenzen in km', () => {
    expect(gridSpacingKm(8)).toBe(100_000_000);
    expect(gridSpacingKm(9)).toBe(1_000_000_000);
  });
});

describe('pixelsPerSceneUnit', () => {
  it('skaliert umgekehrt proportional zur Distanz', () => {
    const near = pixelsPerSceneUnit(100, HEIGHT, FOV);
    const far = pixelsPerSceneUnit(200, HEIGHT, FOV);
    expect(near).toBeCloseTo(far * 2, 9);
  });
});

describe('gridLevelOpacity', () => {
  it('ist bei zu dichten Linien null und bei gut lesbaren Abständen voll', () => {
    expect(gridLevelOpacity(5)).toBe(0);
    expect(gridLevelOpacity(200)).toBe(1);
    expect(gridLevelOpacity(5000)).toBe(0);
  });

  it('steigt bis zur vollen Deckkraft und fällt danach wieder ab', () => {
    const rising = [20, 30, 40, 50, 60].map(gridLevelOpacity);
    const falling = [500, 600, 700, 800, 1000].map(gridLevelOpacity);
    for (let i = 1; i < rising.length; i++) expect(rising[i]).toBeGreaterThanOrEqual(rising[i - 1]);
    for (let i = 1; i < falling.length; i++) expect(falling[i]).toBeLessThanOrEqual(falling[i - 1]);
    expect(rising[0]).toBe(0);
    expect(falling.at(-1)).toBe(0);
  });
});

describe('activeGridLevels', () => {
  it('zeigt bei Heranzoomen feinere Stufen und bei Herauszoomen gröbere', () => {
    const close = activeGridLevels(distanceForSpacingPx(6, 150), HEIGHT, FOV);
    const far = activeGridLevels(distanceForSpacingPx(10, 150), HEIGHT, FOV);
    expect(close.some((level) => level.power === 6)).toBe(true);
    expect(far.some((level) => level.power === 10)).toBe(true);
    expect(far.some((level) => level.power === 6)).toBe(false);
  });

  it('bleibt auf die Stufen zwischen Minimum und Maximum beschränkt', () => {
    for (const level of activeGridLevels(1e-6, HEIGHT, FOV)) {
      expect(level.power).toBeGreaterThanOrEqual(GRID_MIN_POWER);
      expect(level.power).toBeLessThanOrEqual(GRID_MAX_POWER);
      expect(level.opacity).toBeGreaterThan(0);
      expect(level.opacity).toBeLessThanOrEqual(1);
    }
  });

  it('zeigt bei großer Distanz mindestens eine Stufe', () => {
    expect(activeGridLevels(distanceForSpacingPx(9, 200), HEIGHT, FOV).length).toBeGreaterThan(0);
  });
});

describe('snapToGrid', () => {
  it('rastet auf das nächste Vielfache ein', () => {
    expect(snapToGrid(26, 10)).toBe(30);
    expect(snapToGrid(-26, 10)).toBe(-30);
    expect(snapToGrid(4, 10)).toBe(0);
  });
});
