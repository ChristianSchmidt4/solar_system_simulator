import { describe, expect, it } from 'vitest';
import { ASTRONOMICAL_UNIT_KM } from '../engine/src/index.js';
import { AU_SCALE, kmToScene } from '../src/simulation/layout';
import {
  MIN_SCHEMATIC_RADIUS_PX,
  PANEL_MARGIN_PX,
  PANEL_SIZE_PX,
  SCHEMATIC_FIT_MARGIN,
  SCHEMATIC_MAX_HALF_EXTENT,
  SCHEMATIC_MIN_HALF_EXTENT,
  arcPoints,
  fadeAlpha,
  fitHalfExtent,
  formatSchematicScale,
  frustumEdges,
  halfExtentFromSlider,
  horizontalHalfAngle,
  isInPanel,
  panelRect,
  projectToEcliptic,
  schematicRadius,
  sliderFromHalfExtent,
} from '../src/simulation/schematic';

describe('formatSchematicScale', () => {
  it('nennt die Gesamtbreite des Quadrats in km mit Zehnerpotenz in 3er-Schritten', () => {
    expect(formatSchematicScale(5500)).toBe('Breite 16,46 · 10⁹ km');
  });

  it('zeigt die engste Stufe in Millionen km', () => {
    expect(formatSchematicScale(SCHEMATIC_MIN_HALF_EXTENT)).toMatch(/^Breite 1,00 · 10⁶ km$/);
  });
});

describe('Zoombereich', () => {
  it('passt den Erde-Mond-Abstand (384.400 km) in das engste Fenster', () => {
    const widthKm = ((2 * SCHEMATIC_MIN_HALF_EXTENT) / AU_SCALE) * ASTRONOMICAL_UNIT_KM;
    expect(widthKm).toBeGreaterThan(2 * 384_400);
  });

  it('zeigt im weitesten Fenster alle Körper bis Neptun (ca. 30 AU) und Pluto (ca. 49 AU)', () => {
    const widthAu = (2 * SCHEMATIC_MAX_HALF_EXTENT) / AU_SCALE;
    expect(widthAu / 2).toBeGreaterThan(50);
  });
});

describe('fitHalfExtent', () => {
  const origin = { x: 0, y: 0, z: 0 };

  it('nimmt den größeren Achsabstand mit Rand, wenn beide im Fenster liegen', () => {
    const focus = { x: 0, y: 0, z: kmToScene(1_000_000_000) };
    const expected = kmToScene(1_000_000_000) * SCHEMATIC_FIT_MARGIN;
    expect(fitHalfExtent(origin, focus)).toBeCloseTo(expected, 6);
  });

  it('berücksichtigt beide Ekliptik-Achsen und ignoriert die Höhe', () => {
    const focus = { x: 300, y: 1e6, z: -800 };
    expect(fitHalfExtent(origin, focus)).toBeCloseTo(800 * SCHEMATIC_FIT_MARGIN, 9);
  });

  it('begrenzt eng benachbarte Paare auf das engste Fenster', () => {
    const focus = { x: kmToScene(384_400), y: 0, z: 0 };
    expect(fitHalfExtent(origin, focus)).toBe(SCHEMATIC_MIN_HALF_EXTENT);
  });

  it('begrenzt weit entfernte Paare auf das weiteste Fenster', () => {
    const focus = { x: 1e9, y: 0, z: 0 };
    expect(fitHalfExtent(origin, focus)).toBe(SCHEMATIC_MAX_HALF_EXTENT);
  });
});

describe('Zoom-Schieber', () => {
  it('reicht von der größten bis zur kleinsten Ausdehnung, rechts ist näher heran', () => {
    expect(halfExtentFromSlider(0)).toBeCloseTo(SCHEMATIC_MAX_HALF_EXTENT, 9);
    expect(halfExtentFromSlider(1)).toBeCloseTo(SCHEMATIC_MIN_HALF_EXTENT, 9);
    expect(halfExtentFromSlider(0.7)).toBeLessThan(halfExtentFromSlider(0.3));
  });

  it('begrenzt Positionen außerhalb von 0…1', () => {
    expect(halfExtentFromSlider(-1)).toBeCloseTo(SCHEMATIC_MAX_HALF_EXTENT, 9);
    expect(halfExtentFromSlider(2)).toBeCloseTo(SCHEMATIC_MIN_HALF_EXTENT, 9);
  });

  it('kehrt sich mit sliderFromHalfExtent um', () => {
    for (const position of [0, 0.25, 0.5, 0.9, 1]) {
      expect(sliderFromHalfExtent(halfExtentFromSlider(position))).toBeCloseTo(position, 9);
    }
  });
});

describe('panelRect', () => {
  it('liegt oben und horizontal mittig', () => {
    const rect = panelRect(1000);
    expect(rect.top).toBe(PANEL_MARGIN_PX);
    expect(rect.left + rect.width / 2).toBe(500);
    expect(rect.width).toBe(PANEL_SIZE_PX);
    expect(rect.height).toBe(PANEL_SIZE_PX);
  });

  it('erkennt Punkte innerhalb des Fensters', () => {
    const rect = panelRect(1000);
    expect(isInPanel(rect.left + 1, rect.top + 1, rect)).toBe(true);
    expect(isInPanel(rect.left - 1, rect.top + 1, rect)).toBe(false);
    expect(isInPanel(10, 10, rect)).toBe(false);
  });
});

describe('fadeAlpha', () => {
  it('ist am Standort voll und fällt linear auf null am Ende', () => {
    expect(fadeAlpha(0, 100, 0.2)).toBeCloseTo(0.2, 12);
    expect(fadeAlpha(50, 100, 0.2)).toBeCloseTo(0.1, 12);
    expect(fadeAlpha(100, 100, 0.2)).toBe(0);
  });

  it('wird nie negativ oder größer als der Scheitelwert', () => {
    expect(fadeAlpha(500, 100, 0.2)).toBe(0);
    expect(fadeAlpha(-5, 100, 0.2)).toBe(0.2);
  });
});

describe('schematicRadius', () => {
  it('nimmt den maßstäblichen Radius, wenn er groß genug ist', () => {
    expect(schematicRadius(10, 1, 1000)).toBe(10);
  });

  it('vergrößert kleine Körper auf die Mindestgröße in Pixeln', () => {
    const halfHeight = 500;
    const viewport = 1000;
    expect(schematicRadius(0.001, halfHeight, viewport)).toBeCloseTo((MIN_SCHEMATIC_RADIUS_PX * 2 * halfHeight) / viewport, 12);
  });
});

describe('horizontalHalfAngle', () => {
  it('ist bei Seitenverhältnis 1 gleich dem halben vertikalen Winkel', () => {
    expect(horizontalHalfAngle(50, 1)).toBeCloseTo((25 * Math.PI) / 180, 12);
  });

  it('wächst mit dem Seitenverhältnis', () => {
    expect(horizontalHalfAngle(50, 2)).toBeCloseTo(Math.atan(2 * Math.tan((25 * Math.PI) / 180)), 12);
  });
});

describe('projectToEcliptic', () => {
  it('verwirft die Höhe über der Ekliptik', () => {
    expect(projectToEcliptic({ x: 3, y: 9, z: -4 })).toEqual({ x: 3, y: -4 });
  });
});

describe('arcPoints', () => {
  it('liegt auf dem Radius um den Standort', () => {
    const points = arcPoints({ x: 3, y: -2 }, { x: 0, y: 1 }, 0.7, 4, 16)!;
    for (const p of points) expect(Math.hypot(p.x - 3, p.y + 2)).toBeCloseTo(4, 10);
  });

  it('spannt das Sichtfeld symmetrisch um die Blickrichtung', () => {
    const points = arcPoints({ x: 0, y: 0 }, { x: 1, y: 0 }, Math.PI / 4, 2, 8)!;
    expect(points[0]!.x).toBeCloseTo(2 * Math.SQRT1_2, 12);
    expect(points[0]!.y).toBeCloseTo(-2 * Math.SQRT1_2, 12);
    expect(points[8]!.y).toBeCloseTo(2 * Math.SQRT1_2, 12);
    expect(points[4]!.x).toBeCloseTo(2, 12);
  });

  it('liefert null, wenn die Blickrichtung in der Ebene keine Richtung hat', () => {
    expect(arcPoints({ x: 0, y: 0 }, { x: 0, y: 0 }, 0.5, 1, 8)).toBeNull();
  });
});

describe('frustumEdges', () => {
  it('legt die Ränder bei Blick nach +X symmetrisch um die Blickrichtung', () => {
    const [left, right] = frustumEdges({ x: 0, y: 0 }, { x: 1, y: 0 }, Math.PI / 4, 10)!;
    expect(left.x).toBeCloseTo(10 * Math.SQRT1_2, 12);
    expect(left.y).toBeCloseTo(10 * Math.SQRT1_2, 12);
    expect(right.x).toBeCloseTo(10 * Math.SQRT1_2, 12);
    expect(right.y).toBeCloseTo(-10 * Math.SQRT1_2, 12);
  });

  it('bei halbem Winkel null fallen beide Ränder auf die Blickrichtung', () => {
    const [left, right] = frustumEdges({ x: 2, y: 1 }, { x: 0, y: 5 }, 0, 4)!;
    expect(left.x).toBeCloseTo(2, 12);
    expect(left.y).toBeCloseTo(5, 12);
    expect(right).toEqual(left);
  });

  it('schließt den Winkel zwischen den Rändern als 2 × halber Winkel ein', () => {
    const eye = { x: -7, y: 3 };
    const forward = { x: 3, y: 4 };
    const half = 0.6;
    const [left, right] = frustumEdges(eye, forward, half, 50)!;
    const a = Math.atan2(left.y - eye.y, left.x - eye.x);
    const b = Math.atan2(right.y - eye.y, right.x - eye.x);
    expect(a - b).toBeCloseTo(2 * half, 12);
  });

  it('hat die Länge `length` vom Standort aus', () => {
    const [left, right] = frustumEdges({ x: 1, y: 1 }, { x: 2, y: -1 }, 0.4, 25)!;
    expect(Math.hypot(left.x - 1, left.y - 1)).toBeCloseTo(25, 10);
    expect(Math.hypot(right.x - 1, right.y - 1)).toBeCloseTo(25, 10);
  });

  it('liefert null, wenn die Blickrichtung in der Ebene keine Richtung hat', () => {
    expect(frustumEdges({ x: 0, y: 0 }, { x: 0, y: 0 }, 0.5, 10)).toBeNull();
  });
});
