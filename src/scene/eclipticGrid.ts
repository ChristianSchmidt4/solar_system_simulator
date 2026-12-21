import * as THREE from 'three';
import { GRID_LINES_PER_SIDE, GRID_MIN_POWER, activeGridLevels, gridSpacingKm, snapToGrid } from '../simulation/grid';
import { kmToScene } from '../simulation/layout';

const LINE_COLOR = 0x8fb4ff;
const PLANE_COLOR = 0x3a6fd8;
const PLANE_OPACITY = 0.07;

/** Gröbere Stufen sind heller, damit sich das Raster wie Millimeterpapier liest. */
function levelBaseOpacity(power: number): number {
  return Math.min(0.7, 0.2 + 0.1 * (power - GRID_MIN_POWER));
}

/**
 * Halbdurchlässige Referenzebene der Ekliptik (Z = 0, in three.js y = 0) mit adaptivem Raster.
 * Jede Zehnerpotenz in km ist eine eigene Linienstufe; sichtbar ist, was bei der aktuellen Zoomstufe
 * einen passenden Bildschirmabstand hat. Die Stufen liegen absolut auf Vielfachen ihres Abstands
 * und folgen dem Blickziel, sodass das Raster unbegrenzt wirkt.
 */
export class EclipticGrid {
  readonly object = new THREE.Group();
  private readonly plane: THREE.Mesh;
  private readonly levels = new Map<number, THREE.LineSegments>();

  constructor() {
    this.object.visible = false;
    this.plane = this.createPlane();
    this.object.add(this.plane);
  }

  update(target: THREE.Vector3, distance: number, viewportHeight: number, fovDeg: number, strength: number): void {
    this.object.visible = strength > 0;
    if (strength <= 0) return;
    const active = activeGridLevels(distance, viewportHeight, fovDeg);
    const shown = new Set<number>();
    (this.plane.material as THREE.MeshBasicMaterial).opacity = PLANE_OPACITY * strength;

    for (const { power, opacity } of active) {
      const level = this.level(power);
      const spacing = kmToScene(gridSpacingKm(power));
      level.position.set(snapToGrid(target.x, spacing), 0, snapToGrid(target.z, spacing));
      (level.material as THREE.LineBasicMaterial).opacity = opacity * levelBaseOpacity(power) * strength;
      level.visible = true;
      shown.add(power);
    }
    for (const [power, level] of this.levels) {
      if (!shown.has(power)) level.visible = false;
    }

    const coarsest = active.at(-1)?.power ?? GRID_MIN_POWER;
    const half = GRID_LINES_PER_SIDE * kmToScene(gridSpacingKm(coarsest));
    this.plane.position.set(target.x, 0, target.z);
    this.plane.scale.set(2 * half, 1, 2 * half);
  }

  private createPlane(): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: PLANE_COLOR,
      transparent: true,
      opacity: PLANE_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geometry, material);
  }

  private level(power: number): THREE.LineSegments {
    const existing = this.levels.get(power);
    if (existing) return existing;
    const level = new THREE.LineSegments(
      this.lineGeometry(kmToScene(gridSpacingKm(power))),
      new THREE.LineBasicMaterial({ color: LINE_COLOR, transparent: true, depthWrite: false }),
    );
    this.object.add(level);
    this.levels.set(power, level);
    return level;
  }

  private lineGeometry(spacing: number): THREE.BufferGeometry {
    const extent = GRID_LINES_PER_SIDE * spacing;
    const positions: number[] = [];
    for (let k = -GRID_LINES_PER_SIDE; k <= GRID_LINES_PER_SIDE; k++) {
      const offset = k * spacing;
      positions.push(-extent, 0, offset, extent, 0, offset);
      positions.push(offset, 0, -extent, offset, 0, extent);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geometry;
  }
}
