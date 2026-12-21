import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { HorizonsClient, SolarSystemSimulation, epochFromTdbSeconds, epochToUtc } from '../engine/src/index.js';
import { BODIES, findBody, findBodyBySlug } from './simulation/bodies';
import type { BodyDefinition, BodyKind } from './simulation/bodies';
import { buildBodyTree } from './simulation/bodyTree';
import type { BodyTreeNode } from './simulation/bodyTree';
import { formatDistance, formatPeriod, formatSpeed, formatVectorKm, parseKm } from './simulation/format';
import { displayOffset, sceneToKm } from './simulation/layout';
import { DistanceHistory } from './simulation/distanceHistory';
import { attachDistanceHover, drawDistanceChart } from './ui/distanceChart';
import { SimulationRunner } from './simulation/runner';
import { loadSnapshot } from './simulation/snapshot';
import { formatSimDate, formatTimeScale, secondsFromDays, showsTimeOfDay, sliderToSpeed } from './simulation/time';
import { readSavedState, savedStatesFor, writeSavedState, FORMAT_VERSION } from './simulation/persistence';
import type { SavedBody, SavedState } from './simulation/persistence';
import { readViewQuery, writeViewQuery } from './simulation/viewQuery';
import { SKY_TEXTURE_URL, createSkyDome, createStarfield } from './scene/starfield';
import { SolarSystem } from './scene/solarSystem';
import { EclipticGrid } from './scene/eclipticGrid';

const SNAPSHOT_URL = `${import.meta.env.BASE_URL}data/snapshot.json`;
const HORIZONS_PROXY_URL = '/horizons-api';
const SAVE_INTERVAL_MS = 5000;
const DEFAULT_CAMERA_POSITION: [number, number, number] = [0, 120, 180];
const launchSearch = window.location.search;

function getEl<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} fehlt`);
  return element as T;
}

const appEl = getEl<HTMLDivElement>('app');
const infoEl = getEl<HTMLDivElement>('info');
const dateEl = getEl<HTMLParagraphElement>('date');
const resetButton = getEl<HTMLButtonElement>('reset-state');
const speedInput = getEl<HTMLInputElement>('speed');
const speedLabel = getEl<HTMLSpanElement>('speed-label');
const fovInput = getEl<HTMLInputElement>('fov');
const fovLabel = getEl<HTMLSpanElement>('fov-label');
const bodyListEl = getEl<HTMLUListElement>('body-list');
const focusNoneButton = getEl<HTMLButtonElement>('focus-none');
const uiToggleButton = getEl<HTMLButtonElement>('ui-toggle');
const moonsToggle = getEl<HTMLInputElement>('show-moons');
const realSizeToggle = getEl<HTMLInputElement>('real-size');
const orbitsToggle = getEl<HTMLInputElement>('show-orbits');
const labelsToggle = getEl<HTMLInputElement>('show-labels');
const gridToggle = getEl<HTMLInputElement>('show-grid');
const texturesToggle = getEl<HTMLInputElement>('show-textures');
const debugToggle = getEl<HTMLInputElement>('show-debug');
let distanceChart: HTMLCanvasElement | null = null;
const distanceHistory = new DistanceHistory();
const pauseButton = getEl<HTMLButtonElement>('pause');
const statusEl = getEl<HTMLParagraphElement>('status');
const speedNoteEl = getEl<HTMLParagraphElement>('speed-note');
type CameraAxis = 'x' | 'y' | 'z';
const cameraAxes: CameraAxis[] = ['x', 'y', 'z'];
const cameraInputs: Record<CameraAxis, HTMLInputElement> = {
  x: getEl<HTMLInputElement>('cam-x'),
  y: getEl<HTMLInputElement>('cam-y'),
  z: getEl<HTMLInputElement>('cam-z'),
};
const cameraPosEl = getEl<HTMLDivElement>('camera-pos');
const zoomDisplayEl = getEl<HTMLDivElement>('zoom-display');
const observerEl = getEl<HTMLSpanElement>('observer');
const dateInput = getEl<HTMLInputElement>('load-date');
const loadButton = getEl<HTMLButtonElement>('load-horizons');
if (!import.meta.env.DEV) {
  dateInput.closest('label')?.remove();
  loadButton.remove();
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
appEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000005);
const starfield = createStarfield(3000);
const sky = createSkyDome(SKY_TEXTURE_URL);
scene.add(sky, starfield);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 200000);
camera.position.set(...DEFAULT_CAMERA_POSITION);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const DEFAULT_MIN_DISTANCE = 0.5;
controls.minDistance = DEFAULT_MIN_DISTANCE;
controls.maxDistance = 10000;

const solarSystem = new SolarSystem(scene);
const eclipticGrid = new EclipticGrid();
scene.add(eclipticGrid.object);
eclipticGrid.setVisible(gridToggle.checked);
let rotating = false;

const state = {
  speed: sliderToSpeed(Number(speedInput.value)),
  paused: false,
  focusId: null as string | null,
  observerId: null as string | null,
  ready: false,
};

let runner: SimulationRunner | null = null;
let periods: ReadonlyMap<string, number> = new Map();
let eccentricities: ReadonlyMap<string, number> = new Map();

function setStatus(text: string, isError = false): void {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

function startWith(next: SimulationRunner): void {
  runner = next;
  periods = next.orbitPeriods();
  eccentricities = next.orbitEccentricities();
  solarSystem.clearTrails();
  solarSystem.update(next.getState(), periods, false);
  syncVisibilityUi();
  state.ready = true;
}

/** Schreibt die Zustände, die sich nicht aus Konstanten ableiten lassen. Vor dem Start ohne Wirkung. */
function persistState(): void {
  if (!runner) return;
  const current = runner;
  const bodies = current.getState().bodies.map((body): SavedBody => ({
    id: body.id,
    position: [body.position.x, body.position.y, body.position.z],
    velocity: [body.velocity.x, body.velocity.y, body.velocity.z],
  }));
  const saved: SavedState = {
    version: FORMAT_VERSION,
    epochTdbSeconds: current.epoch.tdbSecondsSinceJ2000,
    bodies,
    speedExponent: Number(speedInput.value),
    fov: Number(fovInput.value),
    paused: state.paused,
    display: {
      orbits: orbitsToggle.checked,
      labels: labelsToggle.checked,
      grid: gridToggle.checked,
      textures: texturesToggle.checked,
      debug: debugToggle.checked,
      realSize: realSizeToggle.checked,
    },
    hiddenBodyIds: BODIES.filter((def) => !solarSystem.isEnabled(def.id)).map((def) => def.id),
    focusId: state.focusId,
    observerId: state.observerId,
    cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
    cameraTarget: [controls.target.x, controls.target.y, controls.target.z],
  };
  writeSavedState(window.localStorage, saved);
}

/** Stellt Ansicht und Auswahl aus dem gespeicherten Stand wieder her. Erwartet einen bereits gestarteten Lauf. */
function applySavedState(saved: SavedState): void {
  speedInput.value = String(saved.speedExponent);
  syncSpeed();
  fovInput.value = String(saved.fov);
  syncFov();
  setPaused(saved.paused);
  setToggle(orbitsToggle, saved.display.orbits);
  setToggle(labelsToggle, saved.display.labels);
  setToggle(gridToggle, saved.display.grid);
  setToggle(texturesToggle, saved.display.textures);
  setToggle(realSizeToggle, saved.display.realSize ?? true);
  for (const id of saved.hiddenBodyIds) solarSystem.setBodyVisible(id, false);
  syncVisibilityUi();
  if (saved.focusId && solarSystem.isShown(saved.focusId)) setFocus(saved.focusId);
  if (saved.observerId && solarSystem.isShown(saved.observerId)) setObserver(saved.observerId);
  camera.position.set(...saved.cameraPosition);
  controls.target.set(...saved.cameraTarget);
  controls.update();
  setToggle(debugToggle, saved.display.debug);
  persistState();
}

/** Übernimmt Fokus und Beobachter aus der Adresse, sobald sie Parameter enthält. Der Beobachter hat Vorrang. */
function applyViewQuery(search: string): void {
  const view = readViewQuery(search, new Set(BODIES.map((def) => def.slug)));
  if (view.focusSlug !== null || view.observerSlug !== null) {
    const observer = view.observerSlug ? findBodyBySlug(view.observerSlug) : undefined;
    const focus = view.focusSlug ? findBodyBySlug(view.focusSlug) : undefined;
    const observerId = observer && solarSystem.isShown(observer.id) ? observer.id : null;
    const focusId = focus && solarSystem.isShown(focus.id) ? focus.id : null;
    if (observerId) startObserving(observerId);
    else {
      setFocus(focusId);
      setObserver(null);
    }
  }
  syncViewQuery();
}

/** Spiegelt Fokus und Beobachter als Slugs in die Adresszeile, ohne die Seite neu zu laden. */
function syncViewQuery(): void {
  const url = new URL(window.location.href);
  url.search = writeViewQuery(url.search, {
    focusSlug: slugOf(state.focusId),
    observerSlug: slugOf(state.observerId),
  });
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

function slugOf(id: string | null): string | null {
  return id === null ? null : (findBody(id)?.slug ?? null);
}

function setToggle(toggle: HTMLInputElement, checked: boolean): void {
  toggle.checked = checked;
  toggle.dispatchEvent(new Event('change'));
}

async function startFromSnapshot(): Promise<void> {
  try {
    setStatus('Lade Anfangszustände …');
    const saved = readSavedState(window.localStorage);
    const savedStates = saved ? savedStatesFor(saved, BODIES.map((def) => def.id)) : null;
    const next = new SimulationRunner();
    if (saved && savedStates) {
      next.initializeFromStates(epochFromTdbSeconds(saved.epochTdbSeconds), savedStates);
    } else {
      const initial = await loadSnapshot(SNAPSHOT_URL);
      next.initializeFromStates(initial.epoch, initial.states);
    }
    startWith(next);
    if (saved && savedStates) applySavedState(saved);
    applyViewQuery(launchSearch);
    setStatus('');
  } catch (error) {
    setStatus(`Snapshot konnte nicht geladen werden: ${(error as Error).message}`, true);
  }
}

async function startFromHorizons(date: Date): Promise<void> {
  loadButton.disabled = true;
  try {
    setStatus('Lade Daten von JPL Horizons …');
    const client = new HorizonsClient({
      cache: true,
      baseUrl: new URL(HORIZONS_PROXY_URL, window.location.href).href,
      log: (message, details) => console.info(message, details),
    });
    const next = new SimulationRunner(new SolarSystemSimulation({ client, missingGm: 'test-particle' }));
    await next.initializeFromHorizons(date);
    startWith(next);
    persistState();
    setStatus('');
  } catch (error) {
    setStatus(`Horizons-Abfrage fehlgeschlagen: ${(error as Error).message}`, true);
  } finally {
    loadButton.disabled = false;
  }
}

loadButton.addEventListener('click', () => {
  const date = new Date(`${dateInput.value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    setStatus('Bitte ein gültiges Datum wählen.', true);
    return;
  }
  void startFromHorizons(date);
});

/** Setzt Datum, Positionen, Geschwindigkeiten und Ansicht auf den Snapshot-Stand (J2000.0) zurück. */
async function resetToSnapshot(): Promise<void> {
  if (!window.confirm('Datum und Zustand auf den Startzustand (J2000.0) zurücksetzen? Fokus und Beobachter bleiben erhalten.')) return;
  resetButton.disabled = true;
  try {
    setStatus('Setze zurück …');
    const initial = await loadSnapshot(SNAPSHOT_URL);
    const next = new SimulationRunner();
    next.initializeFromStates(initial.epoch, initial.states);
    startWith(next);
    resetView();
    setStatus('');
  } catch (error) {
    setStatus(`Zurücksetzen fehlgeschlagen: ${(error as Error).message}`, true);
  } finally {
    resetButton.disabled = false;
  }
}

/**
 * Ansicht und Anzeigeoptionen auf die Standardwerte aus der HTML-Vorgabe zurücksetzen.
 * Fokus und Beobachter bleiben erhalten; ist ein Beobachter gesetzt, bleibt auch die Kamera an seiner Position.
 */
function resetView(): void {
  for (const def of BODIES) solarSystem.setBodyVisible(def.id, true);
  clearDistanceChart();
  setToggle(moonsToggle, true);
  setToggle(orbitsToggle, true);
  setToggle(labelsToggle, true);
  setToggle(gridToggle, false);
  setToggle(texturesToggle, true);
  setToggle(realSizeToggle, true);
  setToggle(debugToggle, false);
  if (!state.observerId) {
    camera.position.set(...DEFAULT_CAMERA_POSITION);
    controls.target.set(0, 0, 0);
    controls.update();
  }
  syncVisibilityUi();
  persistState();
}

resetButton.addEventListener('click', () => void resetToSnapshot());

const selectButtons = new Map<string, HTMLButtonElement>();
const visibilityBoxes = new Map<string, HTMLInputElement>();
const treeItems = new Map<string, HTMLLIElement>();

function createTreeItem(node: BodyTreeNode): HTMLLIElement {
  const item = document.createElement('li');
  item.setAttribute('role', 'treeitem');
  const row = document.createElement('div');
  row.className = 'tree-row';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'toggle';
  row.appendChild(toggle);

  const box = document.createElement('input');
  box.type = 'checkbox';
  box.className = 'visibility';
  box.title = `${node.def.name} anzeigen`;
  box.setAttribute('aria-label', `${node.def.name} anzeigen`);
  box.addEventListener('change', () => {
    solarSystem.setBodyVisible(node.def.id, box.checked);
    syncVisibilityUi();
    persistState();
  });
  row.appendChild(box);
  visibilityBoxes.set(node.def.id, box);

  const select = document.createElement('button');
  select.type = 'button';
  select.className = 'select';
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.background = `#${node.def.color.toString(16).padStart(6, '0')}`;
  const eye = document.createElement('span');
  eye.className = 'eye';
  eye.textContent = '👁';
  eye.hidden = true;
  select.append(dot, node.def.name, eye);
  select.addEventListener('click', (event) => {
    if (event.ctrlKey) startObserving(node.def.id);
    else setFocus(node.def.id);
  });
  row.appendChild(select);
  item.appendChild(row);
  selectButtons.set(node.def.id, select);
  treeItems.set(node.def.id, item);

  if (node.children.length === 0) {
    toggle.classList.add('spacer');
    toggle.disabled = true;
    return item;
  }

  const childList = document.createElement('ul');
  childList.setAttribute('role', 'group');
  childList.hidden = node.def.kind !== 'star';
  for (const child of node.children) childList.appendChild(createTreeItem(child));
  item.appendChild(childList);

  const sync = (): void => {
    toggle.textContent = childList.hidden ? '▸' : '▾';
    toggle.setAttribute('aria-expanded', String(!childList.hidden));
    toggle.setAttribute('aria-label', `${node.def.name}: Unterkörper ${childList.hidden ? 'einblenden' : 'ausblenden'}`);
  };
  toggle.addEventListener('click', () => {
    childList.hidden = !childList.hidden;
    sync();
  });
  sync();
  return item;
}

for (const root of buildBodyTree(BODIES)) bodyListEl.appendChild(createTreeItem(root));

/** Klappt alle Vorfahren auf, damit der fokussierte Körper in der Liste sichtbar ist. */
function revealInTree(id: string): void {
  for (let li = treeItems.get(id)?.parentElement?.closest('li'); li; li = li.parentElement?.closest('li')) {
    const group = li.querySelector(':scope > ul');
    if (group instanceof HTMLElement && group.hidden) {
      group.hidden = false;
      const toggle = li.querySelector<HTMLButtonElement>(':scope > .tree-row > .toggle');
      if (toggle) toggle.textContent = '▾';
    }
  }
}

const labels = new Map<string, HTMLDivElement>();
for (const def of BODIES) {
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = def.name;
  appEl.appendChild(label);
  labels.set(def.id, label);
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownAt: { x: number; y: number } | null = null;

/** Das Ekliptik-Raster zeigt die Drehung an: Es ist sichtbar, solange die linke Maustaste zum Drehen gehalten wird. */
function syncGridVisibility(): void {
  eclipticGrid.setVisible(gridToggle.checked || rotating);
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  pointerDownAt = { x: event.clientX, y: event.clientY };
  rotating = event.button === 0;
  syncGridVisibility();
});

for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => {
    rotating = false;
    syncGridVisibility();
  });
}

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDownAt) return;
  const moved = Math.hypot(event.clientX - pointerDownAt.x, event.clientY - pointerDownAt.y);
  pointerDownAt = null;
  if (moved > 5) return;

  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(solarSystem.pickables, false)[0];
  if (hit) {
    const id = hit.object.userData.bodyId as string;
    if (event.ctrlKey) startObserving(id);
    else setFocus(id);
  }
});

/** Darstellungsradius des Körpers in Szenen-Einheiten, so wie er gerade gezeichnet wird. */
function renderedRadius(id: string): number {
  const view = solarSystem.get(id);
  return view.def.visualRadius * view.shape.scale.x;
}

/** Der Beobachter steht auf dem Körper; die Kamera rückt um seinen Radius auf der Sichtlinie vor und fliegt mit ihm mit. */
function startObserving(id: string): void {
  if (state.focusId !== id) setFocus(id);
  setObserver(id);
  const body = new THREE.Vector3();
  solarSystem.get(id).group.getWorldPosition(body);
  const sight = body.clone().sub(camera.position);
  const distance = sight.length();
  controls.target.copy(body);
  if (distance > 0) camera.position.addScaledVector(sight, renderedRadius(id) / distance);
  controls.update();
}

function setObserver(id: string | null): void {
  state.observerId = id;
  lastObserverPosition = null;
  controls.minDistance = id ? renderedRadius(id) : DEFAULT_MIN_DISTANCE;
  solarSystem.setObserved(id);
  syncObserverUi();
  persistState();
  syncViewQuery();
}

/** Zeigt den Beobachter in der Körperliste (👁), im Infobereich und im Beobachter-Fenster. */
function syncObserverUi(): void {
  for (const def of BODIES) {
    const eye = selectButtons.get(def.id)?.querySelector<HTMLElement>('.eye');
    if (eye) eye.hidden = def.id !== state.observerId;
  }
  const observeButton = infoEl.querySelector<HTMLButtonElement>('.observe');
  if (observeButton) observeButton.textContent = observeButtonLabel(state.focusId);
  const name = state.observerId ? findBody(state.observerId)?.name : undefined;
  observerEl.textContent = `Beobachter: ${name ?? 'frei'}`;
}

function observeButtonLabel(id: string | null): string {
  return id !== null && state.observerId === id ? 'Beobachter lösen' : 'Als Beobachter setzen';
}

infoEl.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.matches('.observe') || !state.focusId) return;
  if (state.observerId === state.focusId) setObserver(null);
  else startObserving(state.focusId);
});

function clearDistanceChart(): void {
  distanceHistory.clear();
  if (!distanceChart) return;
  distanceChart.getContext('2d')?.clearRect(0, 0, distanceChart.width, distanceChart.height);
  distanceChart.hidden = true;
}

function setFocus(id: string | null): void {
  state.focusId = id;
  persistState();
  syncViewQuery();
  clearDistanceChart();
  focusNoneButton.innerHTML = id ? `<u>F</u>okus lösen: ${findBody(id)?.name ?? id}` : '<u>F</u>okus lösen';
  motionEl = null;
  lastMotionText = '';
  for (const [bodyId, button] of selectButtons) button.classList.toggle('active', bodyId === id);
  if (!id) {
    setObserver(null);
    infoEl.innerHTML = '';
    return;
  }
  const def = findBody(id);
  if (!def) return;
  revealInTree(id);
  selectButtons.get(id)?.scrollIntoView({ block: 'nearest' });
  const periodSeconds = periods.get(id);
  const eccentricity = eccentricities.get(id);
  infoEl.innerHTML = `
    <h2>${def.name}</h2>
    <p>${def.description}</p>
    ${def.radiusKm === undefined ? '' : `<p>Durchmesser: ${(def.radiusKm * 2).toLocaleString('de-DE')} km</p>`}
    ${periodSeconds === undefined ? '' : `<p>Umlaufzeit: ${formatPeriod(periodSeconds)}</p>`}
    ${eccentricity === undefined ? '' : `<p>Bahnexzentrizität: ${eccentricity.toLocaleString('de-DE', { maximumFractionDigits: 4 })}</p>`}
    ${def.gm === null ? '<p>Masse: unbekannt, wird als Testteilchen simuliert.</p>' : ''}
    <p class="motion"></p>
    <button class="observe" type="button"></button>
    <p class="debug"></p>
    <canvas class="distance-chart" width="260" height="110" hidden></canvas>
  `;
  motionEl = infoEl.querySelector<HTMLParagraphElement>('.motion');
  debugEl = infoEl.querySelector<HTMLParagraphElement>('.debug');
  distanceChart = infoEl.querySelector<HTMLCanvasElement>('.distance-chart');
  if (distanceChart) attachDistanceHover(distanceChart, () => distanceHistory.toArray());
  lastDebugText = null;
  updateMotion();
  updateDebug();
  syncObserverUi();
}

let motionEl: HTMLParagraphElement | null = null;
let lastMotionText = '';
let debugEl: HTMLParagraphElement | null = null;
let lastDebugText: string | null = null;

/** Position des fokussierten Körpers in Ekliptik-km (Ursprung Baryzentrum), nur bei aktivierter Debug-Anzeige. */
function updateDebug(): void {
  if (!debugEl || !state.focusId || !runner) return;
  let text = '';
  if (debugToggle.checked && runner.hasBody(state.focusId)) {
    const { position } = runner.getBodyState(state.focusId);
    const distanceLabel = state.observerId ? `Entfernung zu ${findBody(state.observerId)?.name}` : 'Entfernung zum Beobachter';
    const observer = state.observerId && runner.hasBody(state.observerId)
      ? runner.getBodyState(state.observerId).position
      : sceneToKm(camera.position);
    const distance = Math.hypot(observer.x - position.x, observer.y - position.y, observer.z - position.z);
    if (distanceChart) {
      distanceChart.hidden = false;
      if (distanceHistory.record(epochToUtc(runner.epoch).getTime(), distance)) drawDistanceChart(distanceChart, distanceHistory.toArray());
    }
    const coordinates = formatVectorKm(position.x, position.y, position.z);
    text =
      `Position (Ekliptik) in ${coordinates.unit}\nx ${coordinates.x} | y ${coordinates.y} | z ${coordinates.z}\n` +
      `${distanceLabel} ${formatDistance(distance)}`;
  }
  if (text === lastDebugText) return;
  lastDebugText = text;
  debugEl.textContent = text;
}

/** Entfernung und Geschwindigkeit des fokussierten Körpers relativ zu seinem Eltern-Körper. */
function updateMotion(): void {
  if (!motionEl || !state.focusId || !runner) return;
  const def: BodyDefinition | undefined = findBody(state.focusId);
  if (!def) return;
  let text: string;
  if (!runner.hasBody(def.id)) {
    text = 'Nicht Teil der Simulation.';
  } else {
    const motion = runner.getMotion(def.id, def.parent);
    const reference = def.parent ? findBody(def.parent)?.name : 'Baryzentrum';
    text =
      `Entfernung zu ${reference}: ${formatDistance(motion.distanceKm)}\n` +
      `Geschwindigkeit relativ zu ${reference}: ${formatSpeed(motion.speedKmPerSecond)}`;
  }
  if (text === lastMotionText) return;
  lastMotionText = text;
  motionEl.textContent = text;
}

focusNoneButton.addEventListener('click', () => setFocus(null));

uiToggleButton.addEventListener('click', () => {
  const collapsed = !document.body.classList.contains('ui-collapsed');
  document.body.classList.toggle('ui-collapsed', collapsed);
  uiToggleButton.setAttribute('aria-expanded', String(!collapsed));
  uiToggleButton.textContent = collapsed ? '»' : '«';
  uiToggleButton.title = collapsed ? 'Panel ausklappen' : 'Panel einklappen';
});

/** Übernimmt die Sichtbarkeit aus der Szene in Baum, Auswahl und Sammel-Checkboxen. */
function syncVisibilityUi(): void {
  for (const [id, box] of visibilityBoxes) box.checked = solarSystem.isEnabled(id);
  for (const [id, button] of selectButtons) button.disabled = !solarSystem.isShown(id);
  syncKindToggle(moonsToggle, 'moon');
  if (state.focusId && !solarSystem.isShown(state.focusId)) setFocus(null);
  if (state.observerId && !solarSystem.isShown(state.observerId)) setObserver(null);
}

function syncKindToggle(toggle: HTMLInputElement, kind: BodyKind): void {
  const { total, enabled } = solarSystem.kindCount(kind);
  toggle.checked = enabled === total;
  toggle.indeterminate = enabled > 0 && enabled < total;
}

moonsToggle.addEventListener('change', () => {
  solarSystem.setKindVisible('moon', moonsToggle.checked);
  syncVisibilityUi();
  persistState();
});

realSizeToggle.addEventListener('change', () => {
  solarSystem.setStretched(!realSizeToggle.checked);
  persistState();
});

function syncSpeed(): void {
  state.speed = sliderToSpeed(Number(speedInput.value));
  speedLabel.textContent = formatTimeScale(state.speed);
}

speedInput.addEventListener('input', syncSpeed);
speedInput.addEventListener('change', persistState);

function syncFov(): void {
  camera.fov = Number(fovInput.value);
  camera.updateProjectionMatrix();
  fovLabel.textContent = `${fovInput.value}°`;
}

fovInput.addEventListener('input', syncFov);
fovInput.addEventListener('change', persistState);

orbitsToggle.addEventListener('change', () => {
  solarSystem.setOrbitsVisible(orbitsToggle.checked);
  persistState();
});

labelsToggle.addEventListener('change', persistState);

gridToggle.addEventListener('change', () => {
  syncGridVisibility();
  persistState();
});

texturesToggle.addEventListener('change', () => {
  solarSystem.setTexturesVisible(texturesToggle.checked);
  sky.visible = texturesToggle.checked;
  starfield.visible = !texturesToggle.checked;
  persistState();
});

/** Bewegungspfeile aller sichtbaren Körper, Länge und Richtung je Geschwindigkeit relativ zum Eltern-Körper. */
function updateArrows(): void {
  if (!debugToggle.checked || !runner) return;
  for (const def of BODIES) {
    if (!runner.hasBody(def.id)) continue;
    solarSystem.setMotion(def.id, runner.getMotion(def.id, def.parent).velocityKmPerSecond);
  }
}

debugToggle.addEventListener('change', () => {
  lastDebugText = null;
  cameraPosEl.hidden = !debugToggle.checked;
  if (!debugToggle.checked) clearDistanceChart();
  solarSystem.setArrowsVisible(debugToggle.checked);
  solarSystem.setRotationsVisible(debugToggle.checked);
  updateArrows();
  updateDebug();
  persistState();
});

function setPaused(paused: boolean): void {
  state.paused = paused;
  pauseButton.innerHTML = state.paused ? 'Weiter (<u>P</u>)' : '<u>P</u>ause';
}

pauseButton.addEventListener('click', () => {
  setPaused(!state.paused);
  persistState();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && event.target === document.body) {
    event.preventDefault();
    pauseButton.click();
  }
});

interface KeyboardShortcut {
  readonly id: string;
  readonly key: string;
  readonly shift?: boolean;
}

const KEYBOARD_SHORTCUTS: readonly KeyboardShortcut[] = [
  { id: 'show-orbits', key: 'b' },
  { id: 'show-labels', key: 'n' },
  { id: 'show-grid', key: 't' },
  { id: 'show-moons', key: 'm' },
  { id: 'real-size', key: 'g' },
  { id: 'show-textures', key: 'r' },
  { id: 'show-debug', key: 'd' },
  { id: 'pause', key: 'p' },
  { id: 'reset-state', key: 'z' },
  { id: 'focus-none', key: 'f' },
  { id: 'load-horizons', key: 'h' },
  { id: 'ui-toggle', key: 'u', shift: true },
];

function describeShortcut(shortcut: KeyboardShortcut): string {
  return shortcut.shift ? `AltGr+Umschalt+${shortcut.key.toUpperCase()}` : `AltGr+${shortcut.key.toUpperCase()}`;
}

for (const shortcut of KEYBOARD_SHORTCUTS) {
  const element = document.getElementById(shortcut.id);
  if (!element) continue;
  const hint = `Tastenkürzel: ${describeShortcut(shortcut)}`;
  element.title = element.title ? `${element.title} · ${hint}` : hint;
}

function isTextEntry(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'range'].includes(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

window.addEventListener('keydown', (event) => {
  if (!event.getModifierState('AltGraph') || isTextEntry(event.target)) return;
  const shortcut = KEYBOARD_SHORTCUTS.find((s) => event.code === `Key${s.key.toUpperCase()}` && (s.shift ?? false) === event.shiftKey);
  if (!shortcut) return;
  const element = document.getElementById(shortcut.id);
  if (!element) return;
  event.preventDefault();
  element.click();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const tmp = new THREE.Vector3();
const observerPosition = new THREE.Vector3();
let lastObserverPosition: THREE.Vector3 | null = null;

/** Verschiebt die Kamera um die Bewegung des beobachteten Körpers, damit Abstand und Blickrichtung bleiben. */
function followObserver(): void {
  if (!state.observerId) {
    lastObserverPosition = null;
    return;
  }
  solarSystem.get(state.observerId).group.getWorldPosition(observerPosition);
  if (lastObserverPosition) camera.position.add(observerPosition).sub(lastObserverPosition);
  (lastObserverPosition ??= new THREE.Vector3()).copy(observerPosition);
}

function updateLabels(): void {
  const visible = labelsToggle.checked;
  for (const view of BODIES.map((def) => solarSystem.get(def.id))) {
    const label = labels.get(view.def.id);
    if (!label) continue;
    view.mesh.getWorldPosition(tmp);
    tmp.project(camera);
    const onScreen = visible && tmp.z < 1 && solarSystem.isShown(view.def.id) && !solarSystem.isObserved(view.def.id);
    label.style.display = onScreen ? 'block' : 'none';
    if (onScreen) {
      label.style.left = `${((tmp.x + 1) / 2) * window.innerWidth}px`;
      label.style.top = `${((-tmp.y + 1) / 2) * window.innerHeight}px`;
    }
  }
}

/** Abstand der Kamera zum Blickziel als Zoom-Anzeige oben rechts. */
function updateZoom(): void {
  const eye = sceneToKm(camera.position);
  const target = sceneToKm(controls.target);
  const distance = Math.hypot(eye.x - target.x, eye.y - target.y, eye.z - target.z);
  const text = `Zoom: ${formatDistance(distance)}`;
  if (zoomDisplayEl.textContent !== text) zoomDisplayEl.textContent = text;
}

/** Kameraposition in Ekliptik-km (Ursprung Baryzentrum). Ein Feld mit Eingabefokus bleibt unverändert. */
function updateCameraPosition(): void {
  const p = sceneToKm(camera.position);
  for (const axis of cameraAxes) {
    const input = cameraInputs[axis];
    if (document.activeElement === input) continue;
    const text = formatDistance(p[axis]);
    if (input.value !== text) input.value = text;
  }
}

/** Übernimmt eine manuelle Eingabe; die übrigen Achsen bleiben unverändert. Der Blick bleibt auf dem Fokus. Beendet den Beobachter-Modus. */
function applyCameraInput(axis: CameraAxis): void {
  const input = cameraInputs[axis];
  const current = sceneToKm(camera.position);
  const value = parseKm(input.value);
  if (value !== null) {
    const scene = displayOffset({ ...current, [axis]: value });
    camera.position.set(scene.x, scene.y, scene.z);
    setObserver(null);
  }
  input.value = formatDistance(sceneToKm(camera.position)[axis]);
  input.blur();
  persistState();
}

for (const axis of cameraAxes) {
  const input = cameraInputs[axis];
  input.addEventListener('change', () => applyCameraInput(axis));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });
}

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (runner) {
    const requested = state.paused ? 0 : secondsFromDays(dt * state.speed);
    const current = runner;
    const result = current.advance(requested, 0, (snapshot) => solarSystem.update(snapshot, periods, true));
    solarSystem.update(current.getState(), periods, false);
    dateEl.textContent = formatSimDate(current.epoch, showsTimeOfDay(state.speed));
    speedNoteEl.textContent = result.limited ? 'Zeitraffer wird durch die Rechenleistung begrenzt.' : '';
    updateMotion();
    updateDebug();
    updateArrows();
  }

  followObserver();
  if (state.focusId) {
    const target = solarSystem.get(state.focusId).group;
    target.getWorldPosition(controls.target);
  }

  controls.update();
  solarSystem.updateScale(camera.position);
  updateCameraPosition();
  updateZoom();
  eclipticGrid.update(
    controls.target,
    camera.position.distanceTo(controls.target),
    window.innerHeight,
    camera.fov,
  );
  renderer.render(scene, camera);
  updateLabels();

  requestAnimationFrame(frame);
}

dateInput.value = new Date().toISOString().slice(0, 10);
solarSystem.setOrbitsVisible(orbitsToggle.checked);
solarSystem.setStretched(!realSizeToggle.checked);
solarSystem.setTexturesVisible(texturesToggle.checked);
sky.visible = texturesToggle.checked;
starfield.visible = !texturesToggle.checked;
solarSystem.setArrowsVisible(debugToggle.checked);
solarSystem.setRotationsVisible(debugToggle.checked);
cameraPosEl.hidden = !debugToggle.checked;
syncVisibilityUi();
void startFromSnapshot();
window.setInterval(persistState, SAVE_INTERVAL_MS);
requestAnimationFrame(frame);
