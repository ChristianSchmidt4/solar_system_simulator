import * as THREE from 'three';
import { primeMeridianAngleRad, rotationAxisEcliptic, rotationNodeEcliptic } from '../../engine/src/index.js';
import type { BodyRotation, Epoch } from '../../engine/src/index.js';
import { vectorToScene } from '../simulation/layout';

/** Lokale Polrichtung der Kugelgeometrie (SphereGeometry hat ihre Pole auf +Y). */
const LOCAL_POLE = new THREE.Vector3(0, 1, 0);

/**
 * Ausrichtung der lokalen Achsen auf den Körper: +Y zeigt zum Pol, +X zum aufsteigenden Knoten (W = 0).
 * Eine Drehung um +Y um den Meridianwinkel W bringt +X dann auf den Nullmeridian.
 */
export function poleBasisQuaternion(rotation: BodyRotation): THREE.Quaternion {
  const axis = unit(vectorToScene(rotationAxisEcliptic(rotation)));
  const node = unit(vectorToScene(rotationNodeEcliptic(rotation)));
  const basis = new THREE.Matrix4().makeBasis(node, axis, node.clone().cross(axis));
  return new THREE.Quaternion().setFromRotationMatrix(basis);
}

/**
 * Kugel mit Oberflächenkarte in ihrer Polausrichtung. Die Gruppe `object` richtet den Pol aus,
 * das Mesh dreht sich darin um die Polachse und folgt so der Eigenrotation.
 */
export class BodySurface {
  readonly object = new THREE.Group();
  private readonly spin = new THREE.Quaternion();

  constructor(
    private readonly mesh: THREE.Mesh,
    private readonly rotation: BodyRotation,
  ) {
    this.object.quaternion.copy(poleBasisQuaternion(rotation));
    this.object.add(mesh);
  }

  update(epoch: Epoch): void {
    const angle = primeMeridianAngleRad(this.rotation, epoch);
    this.spin.setFromAxisAngle(LOCAL_POLE, angle);
    this.mesh.quaternion.copy(this.spin);
  }
}

function unit(v: { x: number; y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z).normalize();
}
