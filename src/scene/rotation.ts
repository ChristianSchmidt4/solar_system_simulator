import * as THREE from 'three';
import { rotationAxisEcliptic, spinAngleRad } from '../../engine/src/index.js';
import type { BodyRotation, Epoch } from '../../engine/src/index.js';
import type { BodyDefinition } from '../simulation/bodies';
import { vectorToScene } from '../simulation/layout';

const GRID_RADIUS_FACTOR = 1.25;
const GRID_OPACITY = 0.25;
const PRIME_MERIDIAN_OPACITY = 0.9;
const PRIME_MERIDIAN_TUBE_FACTOR = 0.012;
const AXIS_LENGTH_FACTOR = 2;
const AXIS_OPACITY = 0.6;
const SEGMENTS = 32;
const LATITUDE_LINES = 5;
const LONGITUDE_LINES = 12;
/** Lokale Polrichtung: Gitter und Achse liegen entlang +Y, die Gruppe richtet sie auf den Pol aus. */
const LOCAL_POLE = new THREE.Vector3(0, 1, 0);

/** Rotationsachse und rotierende Gitterkugel eines Körpers. Nur im Debug-Modus sichtbar. */
export class RotationView {
  readonly object = new THREE.Group();
  private readonly spinner: THREE.Group;
  private readonly rotation: BodyRotation;

  constructor(def: BodyDefinition) {
    if (!def.rotation) throw new Error(`Keine Rotationsdaten für ${def.name}.`);
    this.rotation = def.rotation;
    const pole = vectorToScene(rotationAxisEcliptic(def.rotation));
    const axis = new THREE.Vector3(pole.x, pole.y, pole.z).normalize();

    this.spinner = new THREE.Group();
    this.spinner.add(createGrid(def), createPrimeMeridian(def));

    this.object.add(this.spinner, createAxis(def));
    this.object.quaternion.setFromUnitVectors(LOCAL_POLE, axis);
    this.object.visible = false;
  }

  /** Dreht das Gitter um die eigene Polachse. Die Achse selbst bleibt fest. */
  update(epoch: Epoch): void {
    this.spinner.rotation.y = spinAngleRad(this.rotation, epoch);
  }

  setVisible(visible: boolean): void {
    this.object.visible = visible;
  }
}

function createGrid(def: BodyDefinition): THREE.LineSegments {
  const radius = def.visualRadius * GRID_RADIUS_FACTOR;
  const points: number[] = [];
  const pushPath = (path: THREE.Vector3[]): void => {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!;
      const b = path[i + 1]!;
      points.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  };
  const point = (lat: number, lon: number): THREE.Vector3 =>
    new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).multiplyScalar(radius);

  for (let k = 1; k <= LATITUDE_LINES; k++) {
    const lat = -Math.PI / 2 + (Math.PI * k) / (LATITUDE_LINES + 1);
    const circle: THREE.Vector3[] = [];
    for (let s = 0; s <= SEGMENTS; s++) circle.push(point(lat, (2 * Math.PI * s) / SEGMENTS));
    pushPath(circle);
  }
  for (let k = 1; k < LONGITUDE_LINES; k++) {
    const lon = (2 * Math.PI * k) / LONGITUDE_LINES;
    const meridian: THREE.Vector3[] = [];
    for (let s = 0; s <= SEGMENTS; s++) meridian.push(point(-Math.PI / 2 + (Math.PI * s) / SEGMENTS, lon));
    pushPath(meridian);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({
    color: def.color,
    transparent: true,
    opacity: GRID_OPACITY,
    depthWrite: false,
  });
  return new THREE.LineSegments(geometry, material);
}

/** Nullmeridian (lon = 0) als dünne, deckende Röhre, damit er sich vom übrigen Gitter abhebt. */
function createPrimeMeridian(def: BodyDefinition): THREE.Mesh {
  const radius = def.visualRadius * GRID_RADIUS_FACTOR;
  const points: THREE.Vector3[] = [];
  for (let s = 0; s <= SEGMENTS; s++) {
    const lat = -Math.PI / 2 + (Math.PI * s) / SEGMENTS;
    points.push(new THREE.Vector3(Math.cos(lat), Math.sin(lat), 0).multiplyScalar(radius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, SEGMENTS, radius * PRIME_MERIDIAN_TUBE_FACTOR, 6, false);
  const material = new THREE.MeshBasicMaterial({
    color: def.color,
    transparent: true,
    opacity: PRIME_MERIDIAN_OPACITY,
    depthWrite: false,
  });
  return new THREE.Mesh(geometry, material);
}

function createAxis(def: BodyDefinition): THREE.Line {
  const length = def.visualRadius * AXIS_LENGTH_FACTOR;
  const geometry = new THREE.BufferGeometry().setFromPoints([
    LOCAL_POLE.clone().multiplyScalar(-length),
    LOCAL_POLE.clone().multiplyScalar(length),
  ]);
  const material = new THREE.LineBasicMaterial({
    color: def.color,
    transparent: true,
    opacity: AXIS_OPACITY,
    depthWrite: false,
  });
  return new THREE.Line(geometry, material);
}
