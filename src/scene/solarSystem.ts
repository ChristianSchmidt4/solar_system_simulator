import * as THREE from 'three';
import type { SimulationSnapshot, Vec3 } from '../../engine/src/index.js';
import { BODIES, SUN_ID, type BodyDefinition, type BodyKind } from '../simulation/bodies';
import { displayOffset, displayRadius, kmToScene, showsPointMarker, vectorToScene } from '../simulation/layout';
import { Trail, trailAlpha } from '../simulation/trail';
import { BodyVisibility } from '../simulation/visibility';
import { createCenterMarker } from './centerMarker';
import { MotionArrow } from './motionArrow';
import { RotationView } from './rotation';
import { BodySurface } from './surface';
import { Skin, type SkinnedMaterial } from './skin';
import { RING_TEXTURES, SURFACE_TEXTURES, type RingTexture, type SurfaceTexture } from '../simulation/surfaces';

export { AU_SCALE } from '../simulation/layout';

const TRAIL_POINTS = 512;

/** Pfeillänge in Szenen-Einheiten je km/s Geschwindigkeit. */
const ARROW_UNITS_PER_KM_PER_SECOND = 0.1;

export interface BodyView {
  def: BodyDefinition;
  /** Position relativ zum Eltern-Körper; enthält Monde, aber nicht die Körpergröße. */
  group: THREE.Group;
  /** Alles, was die Körpergröße trägt (Kugel, Kreuz, Ring, Gitter, Pfeil). Skalierung nach `displayRadius`. */
  shape: THREE.Group;
  mesh: THREE.Mesh;
  /** Pixelpunkt für Körper, deren Kugel kleiner als wenige Pixel erschiene. Hat keine Größe in der Szene. */
  point: THREE.Points;
  marker: THREE.LineSegments;
  ring?: THREE.Mesh;
  arrow: MotionArrow;
  rotation?: RotationView;
  surface?: BodySurface;
  skin?: Skin;
  ringSkin?: Skin;
}

interface TrailView {
  trail: Trail;
  period: number;
  line: THREE.Line;
  positions: THREE.BufferAttribute;
  colors: THREE.BufferAttribute;
  scratch: Float32Array;
  times: Float64Array;
}

export class SolarSystem {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly views = new Map<string, BodyView>();
  private readonly trails = new Map<string, TrailView>();
  private readonly present = new Set<string>();
  private readonly visibility = new BodyVisibility(BODIES);
  private orbitsVisible = true;
  private arrowsVisible = false;
  private rotationsVisible = false;
  private texturesVisible = true;
  private displayScale = 1;
  private observedId: string | null = null;
  private focusedId: string | null = null;
  private trailTime = Number.NaN;

  constructor(scene: THREE.Scene) {
    const root = new THREE.Group();
    scene.add(root);

    scene.add(new THREE.AmbientLight(0x404060, 0.8));
    root.add(new THREE.PointLight(0xfff2dd, 4, 0, 0));

    for (const def of BODIES) {
      const parent = def.parent ? this.get(def.parent).group : root;

      const group = new THREE.Group();
      const shape = new THREE.Group();
      const mesh = createBodyMesh(def);
      const surfaceTexture = SURFACE_TEXTURES[def.id];
      const surface = def.rotation && surfaceTexture ? new BodySurface(mesh, def.rotation) : undefined;
      const skin = surfaceTexture ? new Skin(mesh.material as SkinnedMaterial) : undefined;
      if (skin && surfaceTexture) loadSurfaceMap(skin, surfaceTexture);
      skin?.setTextured(this.texturesVisible);
      shape.add(surface?.object ?? mesh);
      const marker = createCenterMarker(def);
      shape.add(marker);
      const ring = def.ringRadii ? createRing(def) : undefined;
      const ringTexture = RING_TEXTURES[def.id];
      const ringSkin = ring && ringTexture ? new Skin(ring.material as SkinnedMaterial, RING_PLAIN_OPACITY) : undefined;
      if (ringSkin && ringTexture) loadRingMap(ringSkin, ringTexture);
      ringSkin?.setTextured(this.texturesVisible);
      if (ring) (surface?.object ?? shape).add(ring);
      const arrow = new MotionArrow(def);
      shape.add(arrow.object);
      const rotation = def.rotation ? new RotationView(def) : undefined;
      if (rotation) shape.add(rotation.object);
      const point = createPointMarker(def);
      group.add(point);
      group.add(shape);
      parent.add(group);

      this.views.set(def.id, { def, group, shape, mesh, point, marker, ring, arrow, rotation, surface, skin, ringSkin });
      this.meshes.push(mesh);
    }
  }

  /** Nur sichtbare Körper sind anklickbar (der Raycaster ignoriert `visible` sonst). */
  get pickables(): THREE.Mesh[] {
    return this.meshes.filter((mesh) => this.isShown(mesh.userData.bodyId as string));
  }

  isObserved(id: string): boolean {
    return this.observedId === id;
  }

  /** Der beobachtete Körper bleibt sichtbar; nur seine Bahnspur, sein Pfeil und sein Rotationsgitter entfallen. */
  setObserved(id: string | null): void {
    this.observedId = id;
    this.applyVisibility();
  }

  /** Der fokussierte Körper zeigt keine Bahnspur. */
  setFocused(id: string | null): void {
    this.focusedId = id;
    this.syncTrailVisibility();
  }

  /** Ein Körper ist sichtbar, wenn er simuliert wird und er und seine Vorfahren eingeschaltet sind. */
  isShown(id: string): boolean {
    for (let view = this.views.get(id); view; view = view.def.parent ? this.views.get(view.def.parent) : undefined) {
      if (!this.present.has(view.def.id)) return false;
    }
    return this.visibility.isActive(id);
  }

  /** Im Schema-Modus zählt der Sammel-Schalter für Monde nicht; Monde folgen nur ihrer eigenen Einstellung und ihrem Planeten. */
  isShownInSchematic(id: string): boolean {
    const def = this.get(id).def;
    if (def.kind !== 'moon') return this.isShown(id);
    return this.present.has(id) && this.visibility.isEnabled(id) && def.parent !== undefined && this.isShown(def.parent);
  }


  /** Die eigene Einstellung eines Körpers, unabhängig von seinen Vorfahren. */
  isEnabled(id: string): boolean {
    return this.visibility.isEnabled(id);
  }

  setBodyVisible(id: string, visible: boolean): void {
    this.visibility.setEnabled(id, visible);
    this.applyVisibility();
  }

  setKindVisible(kind: BodyKind, visible: boolean): void {
    this.visibility.setKindEnabled(kind, visible);
    this.applyVisibility();
  }

  kindCount(kind: BodyKind): { total: number; enabled: number } {
    return this.visibility.kindCount(kind);
  }

  private applyVisibility(): void {
    for (const view of this.views.values()) this.applyViewVisibility(view);
    this.syncTrailVisibility();
    this.applyRotationVisibility();
  }

  /** Die Sonne blendet nur ihre Kugel aus, damit ihre Planeten in der Gruppe weiter gerendert werden. */
  private applyViewVisibility(view: BodyView): void {
    const present = this.present.has(view.def.id);
    const enabled = this.visibility.isEnabled(view.def.id);
    if (view.def.kind === 'star') {
      view.group.visible = present;
      view.mesh.visible = enabled;
    } else {
      view.group.visible = present && enabled;
      view.mesh.visible = true;
    }
    view.marker.visible = view.mesh.visible;
  }

  get(id: string): BodyView {
    const view = this.views.get(id);
    if (!view) throw new Error(`Unbekannter Himmelskörper: ${id}`);
    return view;
  }

  /** Gemeinsamer Größenfaktor aller Körper; 1 = Originalgröße. */
  setDisplayScale(scale: number): void {
    this.displayScale = scale;
  }

  /** Skaliert jeden Körper auf seinen Darstellungsradius. Kleine Körper werden als Punkt gezeichnet, die Kugel bleibt maßstäblich. */
  updateScale(camera: THREE.Vector3): void {
    for (const view of this.views.values()) {
      view.group.getWorldPosition(worldPosition);
      const distance = worldPosition.distanceTo(camera);
      const radius = displayRadius(view.def, this.displayScale);
      view.shape.scale.setScalar(radius / view.def.visualRadius);
      view.point.visible = showsPointMarker(radius, distance) && view.group.visible && view.mesh.visible;
    }
  }

  /**
   * Richtet die Körper nach dem Engine-Zustand aus und hängt neue Spurpunkte an.
   * `periods`: Umlaufdauer je Körper in Sekunden (bestimmt Länge und Dichte der Spur).
   */
  update(snapshot: SimulationSnapshot, periods: ReadonlyMap<string, number>, recordTrails: boolean): void {
    const byId = new Map(snapshot.bodies.map((b) => [b.id, b]));
    const elapsed = snapshot.time.elapsedSeconds;
    this.present.clear();
    for (const view of this.views.values()) {
      const body = byId.get(view.def.id);
      if (body) this.present.add(view.def.id);
      this.applyViewVisibility(view);
      if (body && view.rotation) view.rotation.update(snapshot.time.epoch);
      if (body && view.surface) view.surface.update(snapshot.time.epoch);
      if (!body) continue;

      const parentState = view.def.parent ? byId.get(view.def.parent) : undefined;
      if (view.def.id === SUN_ID) {
        view.group.position.set(kmToScene(body.position.x), kmToScene(body.position.z), -kmToScene(body.position.y));
        continue;
      }
      if (!parentState) continue;

      const relative = {
        x: body.position.x - parentState.position.x,
        y: body.position.y - parentState.position.y,
        z: body.position.z - parentState.position.z,
      };
      const offset = displayOffset(relative);
      view.group.position.set(offset.x, offset.y, offset.z);

      if (recordTrails) this.recordTrail(view, periods.get(view.def.id), elapsed);
    }
    if (elapsed !== this.trailTime) {
      for (const entry of this.trails.values()) this.refreshTrail(entry, elapsed);
      this.trailTime = elapsed;
    }
    this.syncTrailVisibility();
  }

  setOrbitsVisible(visible: boolean): void {
    this.orbitsVisible = visible;
    this.syncTrailVisibility();
  }

  /** Bewegungspfeile (Debug-Modus). Ohne Aufruf von `setMotion` bleiben sie ausgeblendet. */
  setArrowsVisible(visible: boolean): void {
    this.arrowsVisible = visible;
    if (visible) return;
    for (const view of this.views.values()) view.arrow.hide();
  }

  /** Schaltet alle Oberflächen- und Ringtexturen zwischen Karte und Vollfarbe um. */
  setTexturesVisible(visible: boolean): void {
    this.texturesVisible = visible;
    for (const view of this.views.values()) {
      view.skin?.setTextured(visible);
      view.ringSkin?.setTextured(visible);
    }
  }

  /** Rotationsachse und Gitterkugel (Debug-Modus). */
  setRotationsVisible(visible: boolean): void {
    this.rotationsVisible = visible;
    this.applyRotationVisibility();
  }

  private applyRotationVisibility(): void {
    for (const view of this.views.values()) {
      view.rotation?.setVisible(this.rotationsVisible && this.isShown(view.def.id) && !this.isObserved(view.def.id));
    }
  }

  /**
   * Richtet den Pfeil eines Körpers nach seiner Geschwindigkeit (km/s, Ekliptik) aus; die Länge wächst mit dem Betrag.
   * Der Pfeil zeigt nur bei sichtbarem, nicht beobachtetem Körper.
   */
  setMotion(id: string, velocityKmPerSecond: Vec3): void {
    const view = this.get(id);
    const speed = Math.hypot(velocityKmPerSecond.x, velocityKmPerSecond.y, velocityKmPerSecond.z);
    if (!this.arrowsVisible || !this.isShown(id) || this.isObserved(id) || speed === 0) {
      view.arrow.hide();
      return;
    }
    const d = vectorToScene(velocityKmPerSecond);
    const length = (speed * ARROW_UNITS_PER_KM_PER_SECOND) / view.shape.scale.x;
    view.arrow.set(new THREE.Vector3(d.x, d.y, d.z).normalize(), length);
  }

  private syncTrailVisibility(): void {
    for (const [id, entry] of this.trails) entry.line.visible = this.orbitsVisible && this.isShown(id) && !this.isObserved(id) && this.focusedId !== id;
  }

  /** Bahnspur eines Körpers als Liste von Punkten (Szenen-Weltkoordinaten), nur wenn er im Schema gezeichnet wird. */
  trailPointsWorld(id: string): Float32Array | null {
    const entry = this.trails.get(id);
    if (!entry || !entry.line.visible) return null;
    const count = entry.line.geometry.drawRange.count;
    const local = entry.positions.array as Float32Array;
    const parent = this.get(this.get(id).def.parent!).group;
    parent.updateWorldMatrix(true, false);
    const out = new Float32Array(3 * count);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromArray(local, 3 * i).applyMatrix4(parent.matrixWorld);
      out.set([v.x, v.y, v.z], 3 * i);
    }
    return out;
  }

  clearTrails(): void {
    for (const t of this.trails.values()) {
      t.trail.clear();
      t.line.geometry.setDrawRange(0, 0);
    }
  }

  private recordTrail(view: BodyView, periodSeconds: number | undefined, elapsed: number): void {
    if (periodSeconds === undefined || !view.def.parent) return;
    let entry = this.trails.get(view.def.id);
    if (!entry) {
      entry = this.createTrail(view, periodSeconds);
      this.trails.set(view.def.id, entry);
    }
    const p = view.group.position;
    if (!entry.trail.record(elapsed, p.x, p.y, p.z)) return;
    this.refreshTrail(entry, elapsed);
  }

  /** Kopiert Punkte und Alpha-Werte in die Geometrie. Punkte ohne Deckkraft bleiben unsichtbar. */
  private refreshTrail(entry: TrailView, elapsed: number): void {
    const count = entry.trail.copyTo(entry.scratch);
    entry.trail.copyTimesTo(entry.times);
    (entry.positions.array as Float32Array).set(entry.scratch.subarray(0, 3 * count));
    entry.positions.needsUpdate = true;
    const colors = entry.colors.array as Float32Array;
    for (let i = 0; i < count; i++) colors[4 * i + 3] = trailAlpha(elapsed - entry.times[i]!, entry.period);
    entry.colors.needsUpdate = true;
    entry.line.geometry.setDrawRange(0, count);
  }

  private createTrail(view: BodyView, periodSeconds: number): TrailView {
    const trail = new Trail(TRAIL_POINTS, periodSeconds / (TRAIL_POINTS - 8));
    const positions = new THREE.BufferAttribute(new Float32Array(3 * TRAIL_POINTS), 3);
    positions.setUsage(THREE.DynamicDrawUsage);
    const colors = new THREE.BufferAttribute(new Float32Array(4 * TRAIL_POINTS).fill(1), 4);
    colors.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setAttribute('color', colors);
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({ color: view.def.color, vertexColors: true, transparent: true });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.visible = this.orbitsVisible;
    this.get(view.def.parent!).group.add(line);
    return {
      trail,
      period: periodSeconds,
      line,
      positions,
      colors,
      scratch: new Float32Array(3 * TRAIL_POINTS),
      times: new Float64Array(TRAIL_POINTS),
    };
  }
}

const worldPosition = new THREE.Vector3();
const RING_PLAIN_COLOR = 0xc8b98a;
const RING_PLAIN_OPACITY = 0.6;

const POINT_SIZE_PX = 3;

function createPointMarker(def: BodyDefinition): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const material = new THREE.PointsMaterial({ color: def.color, size: POINT_SIZE_PX, sizeAttenuation: false });
  const points = new THREE.Points(geometry, material);
  points.visible = false;
  return points;
}

function createBodyMesh(def: BodyDefinition): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(def.visualRadius, 48, 32);
  const material =
    def.id === SUN_ID
      ? new THREE.MeshBasicMaterial({ color: def.color })
      : new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.9, metalness: 0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.bodyId = def.id;
  return mesh;
}

/** Bis die Karte geladen ist, bleibt die Vollfarbe sichtbar. Ein Fehler lässt die Farbe stehen. */
function loadSurfaceMap(skin: Skin, texture: SurfaceTexture): void {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  loader.load(
    texture.url,
    (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      skin.setMap(map);
    },
    undefined,
    () => undefined,
  );
  if (texture.bump) {
    loader.load(texture.bump, (bump) => skin.setBumpMap(bump));
  }
}

function createRing(def: BodyDefinition): THREE.Mesh {
  const radii = def.ringRadii!;
  const geometry = new THREE.RingGeometry(
    def.visualRadius * radii.inner,
    def.visualRadius * radii.outer,
    96,
  );
  geometry.rotateX(-Math.PI / 2);
  if (RING_TEXTURES[def.id]) radialUvs(geometry, radii.inner, radii.outer);
  const material = new THREE.MeshBasicMaterial({
    color: RING_PLAIN_COLOR,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: RING_PLAIN_OPACITY,
    depthWrite: false,
  });
  return new THREE.Mesh(geometry, material);
}

/** Setzt die UV-Koordinaten so, dass die Textur von innerem nach äußerem Ringrand läuft. */
function radialUvs(geometry: THREE.BufferGeometry, inner: number, outer: number): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const x = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    x.fromBufferAttribute(position, i);
    const r = Math.hypot(x.x, x.z);
    uv.setXY(i, (r - inner) / (outer - inner), 0.5);
  }
  uv.needsUpdate = true;
}

/** Farbe und Alphakarte (Streifen, innen → außen) getrennt, damit transparente Bereiche sichtbar sind. */
function loadRingMap(skin: Skin, texture: RingTexture): void {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  loader.load(texture.color, (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    skin.setMap(map);
  });
  if (texture.alpha) {
    loader.load(texture.alpha, (alpha) => skin.setAlphaMap(alpha));
  }
}
