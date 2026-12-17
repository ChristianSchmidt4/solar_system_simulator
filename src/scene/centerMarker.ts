import * as THREE from 'three';
import type { BodyDefinition } from '../simulation/bodies';

/** Ekliptik-Achsen in Szenenkoordinaten (siehe `displayOffset` in `simulation/layout.ts`). */
const AXIS_DIRECTIONS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(0, 1, 0),
];

/** Kreuz im Mittelpunkt eines Körpers in dessen Farbe. Gesamtlänge ist der halbe Durchmesser des Körpers. */
export function createCenterMarker(def: BodyDefinition): THREE.LineSegments {
  const arm = def.visualRadius / 2;
  const positions: number[] = [];
  for (const d of AXIS_DIRECTIONS) positions.push(-d.x * arm, -d.y * arm, -d.z * arm, d.x * arm, d.y * arm, d.z * arm);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: def.color }));
}
