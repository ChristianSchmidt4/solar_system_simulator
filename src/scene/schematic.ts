import * as THREE from 'three';
import { BODIES } from '../simulation/bodies';
import { kmToScene } from '../simulation/layout';
import { arcPoints, fadeAlpha, frustumEdges, horizontalHalfAngle, projectToEcliptic, schematicRadius } from '../simulation/schematic';
import type { Point2 } from '../simulation/schematic';

const CIRCLE_SEGMENTS = 40;
const CONE_STEPS = 8;
const CONE_COLOR = 0xcfe3ff;
const CONE_FILL_ALPHA = 0.16;
const CONE_EDGE_ALPHA = 0.7;
const CONE_LENGTH_FACTOR = 2;
const NEAR_ARC_STEPS = 32;
const NEAR_ARC_COLOR = 0xff8a8a;
const NEAR_ARC_OPACITY = 0.8;
const LINK_COLOR = 0xffd98a;
const LINK_DASH_FRACTION = 0.02;
const TRAIL_OPACITY = 0.35;

/** Render-Layer der Schema-Ansicht. Die 3D-Kamera sieht nur Layer 0, das Schema-Fenster nur Layer 1. */
export const SCHEMATIC_LAYER = 1;

export interface SchematicBody {
  readonly id: string;
  readonly position: THREE.Vector3;
  readonly visible: boolean;
  /** Bahnspur in Szenen-Weltkoordinaten; `null`, wenn keine Spur gezeichnet wird. */
  readonly trail: Float32Array | null;
}

export interface SchematicInput {
  readonly bodies: readonly SchematicBody[];
  readonly eye: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly fovDeg: number;
  readonly aspect: number;
  /** Halbe Kantenlänge des Ausschnitts in Szenen-Einheiten (orthografische Projektion). */
  readonly halfExtent: number;
  /** Nahe Schnittebene der Kamera in Szenen-Einheiten; sie wird als Bogen um die Kamera gezeichnet. */
  readonly near: number;
  readonly panelHeightPx: number;
  readonly link: { readonly observer: THREE.Vector3; readonly focus: THREE.Vector3 } | null;
}

/** Schema-Ansicht: Körper als Kreise, Sichtkegel und Verbindung Fokus–Beobachter, alles in der Ekliptik (Y = 0). */
export class SchematicView {
  readonly object = new THREE.Group();
  private readonly circles = new Map<string, THREE.Mesh>();
  private readonly trails = new Map<string, THREE.Line>();
  private readonly radii = new Map<string, number>();
  private readonly conePositions = new THREE.BufferAttribute(new Float32Array(3 * 2 * (CONE_STEPS + 1)), 3);
  private readonly linkPositions = new THREE.BufferAttribute(new Float32Array(6), 3);
  private readonly linkMaterial = new THREE.LineDashedMaterial({ color: LINK_COLOR, transparent: true });
  private readonly nearPositions = new THREE.BufferAttribute(new Float32Array(3 * (NEAR_ARC_STEPS + 1)), 3);
  private readonly fill: THREE.Mesh;
  private readonly edges: THREE.LineSegments;
  private readonly link: THREE.Line;
  private readonly nearArc: THREE.Line;
  private readonly baseOpacity = new Map<THREE.Material, number>();

  constructor() {
    const circleGeometry = new THREE.CircleGeometry(1, CIRCLE_SEGMENTS);
    circleGeometry.rotateX(-Math.PI / 2);
    for (const def of BODIES) {
      const material = new THREE.MeshBasicMaterial({ color: def.color, transparent: true });
      this.baseOpacity.set(material, 1);
      const mesh = new THREE.Mesh(circleGeometry, material);
      mesh.userData.bodyId = def.id;
      this.circles.set(def.id, mesh);
      this.radii.set(def.id, def.radiusKm !== undefined ? kmToScene(def.radiusKm) : def.visualRadius);
      this.object.add(mesh);

      const trailGeometry = new THREE.BufferGeometry();
      const trailMaterial = new THREE.LineBasicMaterial({ color: def.color, transparent: true, opacity: TRAIL_OPACITY });
      this.baseOpacity.set(trailMaterial, TRAIL_OPACITY);
      const trailLine = new THREE.Line(trailGeometry, trailMaterial);
      trailLine.frustumCulled = false;
      trailLine.visible = false;
      this.trails.set(def.id, trailLine);
      this.object.add(trailLine);
    }

    const vertexCount = 2 * (CONE_STEPS + 1);
    const color = new THREE.Color(CONE_COLOR);
    const fillColors = new Float32Array(4 * vertexCount);
    const edgeColors = new Float32Array(4 * vertexCount);
    for (let k = 0; k <= CONE_STEPS; k++) {
      const f = k / CONE_STEPS;
      for (let side = 0; side < 2; side++) {
        writeColor(fillColors, 2 * k + side, color, fadeAlpha(f, 1, CONE_FILL_ALPHA));
        writeColor(edgeColors, 2 * k + side, color, fadeAlpha(f, 1, CONE_EDGE_ALPHA));
      }
    }
    const fillIndex: number[] = [];
    const edgeIndex: number[] = [];
    for (let k = 0; k < CONE_STEPS; k++) {
      const a = 2 * k;
      const b = 2 * k + 1;
      const c = 2 * k + 2;
      const d = 2 * k + 3;
      fillIndex.push(a, b, c, b, d, c);
      edgeIndex.push(a, c, b, d);
    }

    const fillGeometry = new THREE.BufferGeometry();
    fillGeometry.setAttribute('position', this.conePositions);
    fillGeometry.setAttribute('color', new THREE.BufferAttribute(fillColors, 4));
    fillGeometry.setIndex(fillIndex);
    const fillMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.baseOpacity.set(fillMaterial, 1);
    this.fill = new THREE.Mesh(fillGeometry, fillMaterial);

    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', this.conePositions);
    edgeGeometry.setAttribute('color', new THREE.BufferAttribute(edgeColors, 4));
    edgeGeometry.setIndex(edgeIndex);
    const edgeMaterial = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    this.baseOpacity.set(edgeMaterial, 1);
    this.edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);

    const linkGeometry = new THREE.BufferGeometry();
    linkGeometry.setAttribute('position', this.linkPositions);
    this.baseOpacity.set(this.linkMaterial, 1);
    this.link = new THREE.Line(linkGeometry, this.linkMaterial);

    const nearGeometry = new THREE.BufferGeometry();
    nearGeometry.setAttribute('position', this.nearPositions);
    const nearMaterial = new THREE.LineBasicMaterial({ color: NEAR_ARC_COLOR, transparent: true, opacity: NEAR_ARC_OPACITY });
    this.baseOpacity.set(nearMaterial, NEAR_ARC_OPACITY);
    this.nearArc = new THREE.Line(nearGeometry, nearMaterial);

    for (const object of [this.fill, this.edges, this.link, this.nearArc]) {
      object.frustumCulled = false;
      this.object.add(object);
    }
    this.object.traverse((child) => child.layers.set(SCHEMATIC_LAYER));
  }

  /** Deckkraft aller Schema-Materialien, 0…1. Die Sichtbarkeit der Gruppe steuert der Aufrufer. */
  setStrength(strength: number): void {
    for (const [material, base] of this.baseOpacity) material.opacity = base * strength;
  }

  private updateTrail(id: string, points: Float32Array | null): void {
    const line = this.trails.get(id);
    if (!line) return;
    line.visible = points !== null && points.length >= 6;
    if (!points) return;
    const flat = flattenToEcliptic(points);
    line.geometry.setAttribute('position', new THREE.BufferAttribute(flat, 3));
    line.geometry.setDrawRange(0, flat.length / 3);
  }

  update(input: SchematicInput): void {
    for (const body of input.bodies) {
      const circle = this.circles.get(body.id);
      if (!circle) continue;
      circle.visible = body.visible;
      if (body.visible) {
        circle.position.set(body.position.x, 0, body.position.z);
        circle.scale.setScalar(schematicRadius(this.radii.get(body.id) ?? 0, input.halfExtent, input.panelHeightPx));
      }
      this.updateTrail(body.id, body.trail);
    }

    const length = CONE_LENGTH_FACTOR * input.halfExtent;
    const eye = projectToEcliptic(input.eye);
    const forward = { x: input.target.x - input.eye.x, y: input.target.z - input.eye.z };
    const halfAngle = horizontalHalfAngle(input.fovDeg, input.aspect);
    const arc = arcPoints(eye, forward, halfAngle, input.near, NEAR_ARC_STEPS);
    this.nearArc.visible = arc !== null;
    if (arc) {
      arc.forEach((p, i) => writePlanePoint(this.nearPositions, i, p));
      this.nearPositions.needsUpdate = true;
    }

    const edges = frustumEdges(eye, forward, halfAngle, length);
    this.fill.visible = edges !== null;
    this.edges.visible = edges !== null;
    if (edges) {
      const [left, right] = edges;
      for (let k = 0; k <= CONE_STEPS; k++) {
        const f = k / CONE_STEPS;
        writePlanePoint(this.conePositions, 2 * k, along(eye, left, f));
        writePlanePoint(this.conePositions, 2 * k + 1, along(eye, right, f));
      }
      this.conePositions.needsUpdate = true;
    }

    this.link.visible = input.link !== null;
    if (input.link) {
      const { observer, focus } = input.link;
      writePlanePoint(this.linkPositions, 0, { x: observer.x, y: observer.z });
      writePlanePoint(this.linkPositions, 1, { x: focus.x, y: focus.z });
      this.linkPositions.needsUpdate = true;
      const dash = Math.hypot(observer.x - focus.x, observer.z - focus.z) * LINK_DASH_FRACTION;
      this.linkMaterial.dashSize = dash;
      this.linkMaterial.gapSize = dash;
      this.link.computeLineDistances();
    }
  }
}

/** Bahnlinie in der Ekliptik: Y auf 0 gesetzt, damit sie flach im Schema liegt. */
function flattenToEcliptic(points: Float32Array): Float32Array {
  const flat = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    flat[i] = points[i]!;
    flat[i + 2] = points[i + 2]!;
  }
  return flat;
}

function writeColor(array: Float32Array, index: number, color: THREE.Color, alpha: number): void {
  array[4 * index] = color.r;
  array[4 * index + 1] = color.g;
  array[4 * index + 2] = color.b;
  array[4 * index + 3] = alpha;
}

function writePlanePoint(attribute: THREE.BufferAttribute, index: number, p: Point2): void {
  attribute.setXYZ(index, p.x, 0, p.y);
}

function along(from: Point2, to: Point2, f: number): Point2 {
  return { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f };
}
