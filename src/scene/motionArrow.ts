import * as THREE from 'three';
import type { BodyDefinition } from '../simulation/bodies';

const ARROW_OPACITY = 0.25;
const SHAFT_RADIUS_FACTOR = 0.12;
const HEAD_RADIUS_FACTOR = 0.35;
const HEAD_LENGTH_FACTOR = 0.9;
const HEAD_MAX_SHARE = 0.3;
const MIN_LENGTH = 1e-9;

const UP = new THREE.Vector3(0, 1, 0);

/** 3D-Pfeil aus Zylinder (Schaft) und Kegel (Spitze) in der Farbe eines Körpers. Zeigt in lokaler +Y-Richtung. */
export class MotionArrow {
  readonly object = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly bodyRadius: number;

  constructor(def: BodyDefinition) {
    this.bodyRadius = def.visualRadius;
    const material = new THREE.MeshBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: ARROW_OPACITY,
      depthWrite: false,
    });

    const shaftGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);
    shaftGeometry.translate(0, 0.5, 0);
    this.shaft = new THREE.Mesh(shaftGeometry, material);

    const headGeometry = new THREE.ConeGeometry(1, 1, 16);
    headGeometry.translate(0, 0.5, 0);
    this.head = new THREE.Mesh(headGeometry, material);

    this.object.add(this.shaft, this.head);
  }

  /**
   * Richtet den Pfeil aus und setzt seine Länge. Er beginnt an der Körperoberfläche.
   * `direction`: Einheitsvektor in Szenen-Koordinaten. `length` ≤ 0 blendet ihn aus.
   */
  set(direction: THREE.Vector3, length: number): void {
    this.object.visible = length > MIN_LENGTH;
    if (!this.object.visible) return;

    this.object.quaternion.setFromUnitVectors(UP, direction);
    this.object.position.copy(direction).multiplyScalar(this.bodyRadius);

    const shaftRadius = this.bodyRadius * SHAFT_RADIUS_FACTOR;
    const headRadius = this.bodyRadius * HEAD_RADIUS_FACTOR;
    const headLength = Math.min(this.bodyRadius * HEAD_LENGTH_FACTOR, length * HEAD_MAX_SHARE);
    const shaftLength = length - headLength;

    this.shaft.scale.set(shaftRadius, shaftLength, shaftRadius);
    this.head.position.y = shaftLength;
    this.head.scale.set(headRadius, headLength, headRadius);
  }

  hide(): void {
    this.object.visible = false;
  }
}
