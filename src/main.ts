import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { differenceSeconds, epochFromTdbSeconds, epochFromUtc, epochToUtc } from '../engine/src/index.js';
import type { Epoch } from '../engine/src/index.js';
import { BODIES, findBody, findBodyBySlug } from './simulation/bodies';
import type { BodyDefinition, BodyKind } from './simulation/bodies';
import { buildBodyTree, flattenBodyTree } from './simulation/bodyTree';
import type { BodyTreeNode } from './simulation/bodyTree';
import { fovFromSliderExponent, formatFov, sliderExponentFromFov } from './simulation/fov';
import { formatDegrees, formatDistance, formatPeriod, formatSpeed, formatVectorKm, parseKm } from './simulation/format';
import {
  DISPLAY_SCALE_DEFAULT,
  cameraNearScene,
  displayOffset,
  displayRadius,
  sceneToKm,
  scaleFromSliderExponent,
  sliderExponentFromScale,
} from './simulation/layout';
import {
  OBSERVER_CLEARANCE,
  clampLineOffset,
  eyeOnObserverLine,
  observerLineDirection,
  observerLineLength,
  zoomLineOffset,
} from './simulation/observerLine';
import { DistanceHistory } from './simulation/distanceHistory';
import { attachDistanceHover, drawDistanceChart } from './ui/distanceChart';
import { SimulationRunner } from './simulation/runner';
import { loadSnapshot } from './simulation/snapshot';
import { formatTimeScale, secondsFromDays, showsTimeOfDay, sliderToSpeed } from './simulation/time';
import {
  DATE_INPUT_MIN,
  dateInputValue,
  isAfterMonthRange,
  monthStartEpoch,
  startMonthFor,
  monthUrl,
  parseTargetDate,
  timeInputValue,
} from './simulation/monthlyData';
import { DEFAULT_VIEW, mergeViewQuery, readViewQuery, writeViewQuery } from './simulation/viewQuery';
import type { ViewParams } from './simulation/viewQuery';
import {
  FORMAT_VERSION,
  readSavedState,
  readSavedView,
  savedStatesFor,
  writeSavedState,
  writeSavedView,
} from './simulation/persistence';
import type { SavedBody } from './simulation/persistence';
import { constellationLabelPosition, createConstellationLines, createStarfield } from './scene/starfield';
import type { ConstellationRecord, StarRecord } from './simulation/sky';
import { SolarSystem } from './scene/solarSystem';
import { BackgroundMusic } from './audio/hintergrundMusik';
import { keepScreenAwake } from './screenWakeLock';
import { EclipticGrid } from './scene/eclipticGrid';
import { SCHEMATIC_LAYER, SchematicView } from './scene/schematic';
import {
  PANEL_SIZE_PX,
  SCHEMATIC_HALF_EXTENT,
  fitHalfExtent,
  formatSchematicScale,
  halfExtentFromSlider,
  isInPanel,
  panelRect,
  sliderFromHalfExtent,
} from './simulation/schematic';
import { OverlayFade } from './simulation/fade';
import { FpsCounter, formatFps } from './simulation/fps';

const SNAPSHOT_URL = `${import.meta.env.BASE_URL}data/snapshot.json`;
const SYNC_INTERVAL_MS = 5000;
const DEFAULT_CAMERA_POSITION: [number, number, number] = [0, 120, 180];
const launchSearch = window.location.search;

function getEl<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} fehlt`);
  return element as T;
}

const appEl = getEl<HTMLDivElement>('app');
const infoEl = getEl<HTMLDivElement>('info');
const dateInput = getEl<HTMLInputElement>('sim-date');
const timeInput = getEl<HTMLInputElement>('sim-time');
const timeWrap = getEl<HTMLSpanElement>('sim-time-wrap');
const resetButton = getEl<HTMLButtonElement>('reset-state');
const speedInput = getEl<HTMLInputElement>('speed');
const speedLabel = getEl<HTMLSpanElement>('speed-label');
const fovInput = getEl<HTMLInputElement>('fov');
const fovLabel = getEl<HTMLSpanElement>('fov-label');
const bodyListEl = getEl<HTMLUListElement>('body-list');
const focusNoneButton = getEl<HTMLButtonElement>('focus-none');
const uiToggleButton = getEl<HTMLButtonElement>('ui-toggle');
const moonsToggle = getEl<HTMLInputElement>('show-moons');
const scaleInput = getEl<HTMLInputElement>('scale');
const scaleLabel = getEl<HTMLSpanElement>('scale-label');
const orbitsToggle = getEl<HTMLInputElement>('show-orbits');
const labelsToggle = getEl<HTMLInputElement>('show-labels');
const gridToggle = getEl<HTMLInputElement>('show-grid');
const texturesToggle = getEl<HTMLInputElement>('show-textures');
const debugToggle = getEl<HTMLInputElement>('show-debug');
const schematicLabel = getEl<HTMLLabelElement>('schematic-label');
const schematicToggle = getEl<HTMLInputElement>('show-schematic');
const musicToggle = getEl<HTMLInputElement>('play-music');
const backgroundMusic = new BackgroundMusic();
let distanceChart: HTMLCanvasElement | null = null;
let displayScale = DISPLAY_SCALE_DEFAULT;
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
const fpsDisplayEl = getEl<HTMLDivElement>('fps-display');
const fpsCounter = new FpsCounter();
const observerEl = getEl<HTMLSpanElement>('observer');
dateInput.min = DATE_INPUT_MIN;
const dateNoteEl = getEl<HTMLParagraphElement>('date-note');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
appEl.appendChild(renderer.domElement);
const skyLabelLayer = createLabelLayer();
const bodyLabelLayer = createLabelLayer();
const moonLabelLayer = createLabelLayer();

function createLabelLayer(): HTMLDivElement {
  const layer = document.createElement('div');
  layer.className = 'label-layer';
  appEl.appendChild(layer);
  return layer;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000005);
const starfield = new THREE.Group();
scene.add(starfield);

const constellationLines = new THREE.Group();
scene.add(constellationLines);
const constellationLabels = new Map<string, { label: HTMLDivElement; position: THREE.Vector3 }>();

async function loadSkyCatalog(): Promise<void> {
  const [stars, constellations] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}data/stars.json`).then((r) => r.json() as Promise<StarRecord[]>),
    fetch(`${import.meta.env.BASE_URL}data/constellations.json`).then(
      (r) => r.json() as Promise<ConstellationRecord[]>,
    ),
  ]);
  starfield.add(createStarfield(stars, renderer.getPixelRatio()));
  constellationLines.add(createConstellationLines(constellations));
  for (const constellation of constellations) {
    const label = document.createElement('div');
    label.className = 'label constellation';
    label.textContent = constellation.name;
    skyLabelLayer.appendChild(label);
    constellationLabels.set(constellation.id, { label, position: constellationLabelPosition(constellation) });
  }
  syncSky();
}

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
const schematic = new SchematicView();
schematic.object.visible = false;
scene.add(schematic.object);
const schematicFrame = getEl<HTMLDivElement>('schematic-frame');
const schematicCamera = new THREE.OrthographicCamera(
  -SCHEMATIC_HALF_EXTENT,
  SCHEMATIC_HALF_EXTENT,
  SCHEMATIC_HALF_EXTENT,
  -SCHEMATIC_HALF_EXTENT,
  1,
  100000,
);
schematicCamera.layers.set(SCHEMATIC_LAYER);
schematicCamera.position.set(0, 50000, 0);
schematicCamera.up.set(0, 0, -1);
schematicCamera.lookAt(0, 0, 0);
const schematicZoomInput = getEl<HTMLInputElement>('schematic-zoom');
const schematicScaleEl = getEl<HTMLDivElement>('schematic-scale');
let schematicHalfExtent = SCHEMATIC_HALF_EXTENT;
setSchematicZoom(SCHEMATIC_HALF_EXTENT);
schematicZoomInput.value = String(sliderFromHalfExtent(SCHEMATIC_HALF_EXTENT));
schematicZoomInput.addEventListener('input', () => {
  setSchematicZoom(halfExtentFromSlider(Number(schematicZoomInput.value)));
});

/** Zoom der Schema-Ansicht: `halfExtent` ist die halbe Kantenlänge des Ausschnitts in Szenen-Einheiten. */
function setSchematicZoom(halfExtent: number): void {
  schematicHalfExtent = halfExtent;
  schematicCamera.left = -halfExtent;
  schematicCamera.right = halfExtent;
  schematicCamera.top = halfExtent;
  schematicCamera.bottom = -halfExtent;
  schematicCamera.updateProjectionMatrix();
  schematicScaleEl.textContent = formatSchematicScale(halfExtent);
}

/** Passt den Schema-Zoom an, sobald Beobachter und Fokus gesetzt und verschieden sind. Sonst bleibt der Zoom. */
function fitSchematicToPair(): void {
  const line = observerLine();
  if (!line) return;
  const halfExtent = fitHalfExtent(line.observer, line.focus);
  setSchematicZoom(halfExtent);
  schematicZoomInput.value = String(sliderFromHalfExtent(halfExtent));
}
let rotating = false;
let panning = false;
let wheelPending = false;
let fovHeld = false;
let fovPending = false;
const gridFade = new OverlayFade();
const schemaFade = new OverlayFade();
let gridStrength = 0;
let schemaStrength = 0;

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
let inclinations: ReadonlyMap<string, number> = new Map();

function setStatus(text: string, isError = false): void {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

function startWith(next: SimulationRunner): void {
  runner = next;
  periods = next.orbitPeriods();
  eccentricities = next.orbitEccentricities();
  inclinations = next.orbitInclinations();
  solarSystem.clearTrails();
  solarSystem.update(next.getState(), periods, false);
  syncVisibilityUi();
  state.ready = true;
}

/** Ansicht und Darstellung, wie sie gerade eingestellt sind. Grundlage der Adresszeile. */
function currentView(): ViewParams {
  return {
    focusSlug: slugOf(state.focusId),
    observerSlug: slugOf(state.observerId),
    speed: Number(speedInput.value),
    fov: fovFromSliderExponent(Number(fovInput.value)),
    paused: state.paused,
    music: musicToggle.checked,
    orbits: orbitsToggle.checked,
    labels: labelsToggle.checked,
    grid: gridToggle.checked,
    textures: texturesToggle.checked,
    sky: skyToggle.checked,
    debug: debugToggle.checked,
    schematic: schematicToggle.checked,
    scale: displayScale,
    collapsed: document.body.classList.contains('ui-collapsed'),
    hiddenSlugs: BODIES.filter((def) => !solarSystem.isEnabled(def.id)).map((def) => def.slug),
    offset: observerLine() ? lineOffset : null,
  };
}

/** Id eines Körpers, sofern er gezeigt wird. */
function shownIdOf(slug: string | null): string | null {
  if (slug === null) return null;
  const def = findBodyBySlug(slug);
  return def && solarSystem.isShown(def.id) ? def.id : null;
}

/** Id eines simulierten Körpers, auch wenn er ausgeblendet ist (der Beobachter bleibt gültig). */
function presentIdOf(slug: string | null): string | null {
  if (slug === null) return null;
  const def = findBodyBySlug(slug);
  return def && solarSystem.isPresent(def.id) ? def.id : null;
}

/** Wendet Ansicht und Auswahl an. Die Kamera liegt ohne Beobachter auf dem Standard, mit Beobachter auf dessen Linie. */
function applyView(view: ViewParams): void {
  speedInput.value = String(view.speed);
  syncSpeed();
  fovInput.value = String(sliderExponentFromFov(view.fov));
  syncFov();
  setPaused(view.paused);
  setToggle(musicToggle, view.music);
  setToggle(orbitsToggle, view.orbits);
  setToggle(labelsToggle, view.labels);
  setToggle(gridToggle, view.grid);
  setToggle(texturesToggle, view.textures);
  setToggle(skyToggle, view.sky);
  setScale(view.scale);
  const kept = new Set([view.focusSlug, view.observerSlug].flatMap((slug) => {
    const def = slug === null ? undefined : findBodyBySlug(slug);
    return def ? [def.id] : [];
  }));
  for (const def of BODIES) solarSystem.setBodyVisible(def.id, !view.hiddenSlugs.includes(def.slug), kept);
  syncVisibilityUi();
  const observerId = presentIdOf(view.observerSlug);
  setFocus(shownIdOf(view.focusSlug) ?? shownIdOf(view.observerSlug));
  if (observerId) {
    setObserver(observerId);
    placeCameraAtObserver();
    if (view.offset !== null && observerLine()) lineOffset = view.offset;
  }
  setToggle(debugToggle, view.debug);
  schematicToggle.checked = view.schematic;
  syncSchematicToggle();
  setCollapsed(view.collapsed);
  syncViewQuery();
}

/**
 * Spiegelt die Ansicht als Parameter in die Adresszeile, ohne die Seite neu zu laden, und hält sie im Speicher
 * vor, damit ein Start ohne Parameter (z. B. als PWA) dieselbe Ansicht zeigt. Vor dem Start ohne Wirkung.
 */
function syncViewQuery(): void {
  if (!runner) return;
  const view = currentView();
  writeSavedView(window.localStorage, writeViewQuery('', view));
  const url = new URL(window.location.href);
  url.search = writeViewQuery(url.search, view);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

function slugOf(id: string | null): string | null {
  return id === null ? null : (findBody(id)?.slug ?? null);
}

function setToggle(toggle: HTMLInputElement, checked: boolean): void {
  toggle.checked = checked;
  toggle.dispatchEvent(new Event('change'));
}

/** Schreibt Datum und Körperzustände in den Browser-Speicher. Vor dem Start ohne Wirkung. */
function persistSimulation(): void {
  if (!runner) return;
  const current = runner;
  const bodies = current.getState().bodies.map((body): SavedBody => ({
    id: body.id,
    position: [body.position.x, body.position.y, body.position.z],
    velocity: [body.velocity.x, body.velocity.y, body.velocity.z],
  }));
  writeSavedState(window.localStorage, {
    version: FORMAT_VERSION,
    epochTdbSeconds: current.epoch.tdbSecondsSinceJ2000,
    bodies,
  });
}

async function startFromSnapshot(): Promise<void> {
  try {
    setStatus('Lade Anfangszustände …');
    const next = new SimulationRunner();
    const saved = readSavedState(window.localStorage);
    const savedStates = saved ? savedStatesFor(saved, BODIES.map((def) => def.id)) : null;
    if (saved && savedStates) {
      next.initializeFromStates(epochFromTdbSeconds(saved.epochTdbSeconds), savedStates);
    } else {
      const initial = await loadSnapshot(SNAPSHOT_URL);
      next.initializeFromStates(initial.epoch, initial.states);
    }
    startWith(next);
    const slugs = new Set(BODIES.map((def) => def.slug));
    const stored = readViewQuery(readSavedView(window.localStorage) ?? '', slugs);
    const launch = readViewQuery(launchSearch, slugs);
    applyView(mergeViewQuery(mergeViewQuery(DEFAULT_VIEW, stored), launch));
    setStatus('');
  } catch (error) {
    setStatus(`Snapshot konnte nicht geladen werden: ${(error as Error).message}`, true);
  } finally {
    requestAnimationFrame(frame);
  }
}

/**
 * Laufender Sprung zu einem gewählten Zeitpunkt: Die Monatsdatei ist geladen, die Engine rechnet ab dem
 * Monatsersten in Teilstücken pro Frame bis zum Ziel vor. Erst danach ersetzt `pending` den laufenden Runner.
 */
interface DateJump {
  readonly pending: SimulationRunner;
  readonly start: Epoch;
  readonly target: Epoch;
  readonly beyondRange: boolean;
}

let dateJump: DateJump | null = null;
let dateRequest: AbortController | null = null;

function formatMonth(date: Date): string {
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}.${date.getUTCFullYear()}`;
}

/** Meldung direkt am Datumsfeld. Leerer Text blendet das Element aus. */
function setDateNote(text: string, isError = false): void {
  dateNoteEl.textContent = text;
  dateNoteEl.classList.toggle('error', isError);
  dateInput.setAttribute('aria-invalid', String(isError));
  timeInput.setAttribute('aria-invalid', String(isError));
}

/** Lädt die Monatsdatei zum gewählten Zeitpunkt und startet das Vorrechnen. Die letzte Auswahl gewinnt. */
async function jumpToDate(target: Date): Promise<void> {
  dateRequest?.abort();
  dateRequest = null;
  dateJump = null;
  const start = startMonthFor(target);
  if (!start) {
    setDateNote(`Für ${formatMonth(target)} liegen keine Daten vor.`, true);
    syncDateInputs(true);
    return;
  }
  const request = new AbortController();
  dateRequest = request;
  try {
    setDateNote(`Lade Daten für ${formatMonth(new Date(Date.UTC(start.year, start.month - 1, 1)))} …`);
    const initial = await loadSnapshot(monthUrl(import.meta.env.BASE_URL, start), request.signal);
    if (request.signal.aborted) return;
    const pending = new SimulationRunner();
    pending.initializeFromStates(initial.epoch, initial.states);
    const beyondRange = isAfterMonthRange(target);
    dateJump = { pending, start: monthStartEpoch(start), target: epochFromUtc(target), beyondRange };
    setDateNote(beyondRange ? 'Über 01.2050 hinaus gerechnet, die Genauigkeit sinkt.' : '');
  } catch (error) {
    if (request.signal.aborted) return;
    setDateNote(`Daten für ${formatMonth(target)} konnten nicht geladen werden: ${(error as Error).message}`, true);
  } finally {
    if (dateRequest === request) dateRequest = null;
  }
  if (!dateJump) syncDateInputs(true);
}

/** Ein Teilstück des Vorrechnens pro Frame. Am Ziel übernimmt der neue Runner. */
function continueDateJump(): void {
  if (!dateJump) return;
  const { pending, start, target, beyondRange } = dateJump;
  const remaining = pending.advanceTo(target);
  if (remaining > 0) {
    const total = differenceSeconds(target, start);
    const percent = Math.floor((1 - remaining / total) * 100);
    const note = `Rechne bis ${dateInput.value.split('-').reverse().join('.')} … ${percent} %`;
    setDateNote(beyondRange ? `${note} (Genauigkeit sinkt)` : note);
    return;
  }
  dateJump = null;
  startWith(pending);
  clearDistanceChart();
  persistSimulation();
  syncDateInputs(true);
  setDateNote('');
}

/** Wartezeit nach der letzten Eingabe, damit Zwischenstände beim Tippen (z. B. Jahr „0019“) nichts laden. */
const DATE_INPUT_DELAY_MS = 600;
let dateInputTimer: number | undefined;

function onDateInputChange(): void {
  window.clearTimeout(dateInputTimer);
  setDateNote('');
  dateInputTimer = window.setTimeout(() => {
    const target = parseTargetDate(dateInput.value, timeWrap.hidden ? undefined : timeInput.value);
    if (!target) {
      setDateNote('Bitte ein gültiges Datum wählen.', true);
      return;
    }
    void jumpToDate(target);
  }, DATE_INPUT_DELAY_MS);
}

dateInput.addEventListener('change', onDateInputChange);
timeInput.addEventListener('change', onDateInputChange);
for (const input of [dateInput, timeInput]) input.addEventListener('blur', () => syncDateInputs(true));

let shownDate = '';
let shownTime = '';

/**
 * Zeigt das Simulationsdatum (UTC) in den Feldern. Solange eines den Fokus hat oder ein Sprung läuft, bleiben
 * die Eingaben stehen. Geschrieben wird nur bei einer Änderung; das löst kein `change` aus.
 */
function syncDateInputs(force = false): void {
  timeWrap.hidden = !showsTimeOfDay(state.speed);
  if (!runner || dateJump || dateRequest) return;
  if (document.activeElement === dateInput || document.activeElement === timeInput) return;
  const date = dateInputValue(runner.epoch);
  const time = timeInputValue(runner.epoch);
  if (force || date !== shownDate) dateInput.value = shownDate = date;
  if (force || time !== shownTime) timeInput.value = shownTime = time;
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
  setToggle(skyToggle, true);
  setScale(DISPLAY_SCALE_DEFAULT);
  setToggle(debugToggle, false);
  if (!state.observerId) {
    camera.position.set(...DEFAULT_CAMERA_POSITION);
    controls.target.set(0, 0, 0);
    controls.update();
  }
  syncVisibilityUi();
  syncViewQuery();
}

resetButton.addEventListener('click', () => {
  if (!window.confirm('Ansicht und Anzeigeoptionen zurücksetzen? Datum, Fokus und Beobachter bleiben erhalten.')) return;
  resetView();
});

const selectButtons = new Map<string, HTMLButtonElement>();
const visibilityBoxes = new Map<string, HTMLInputElement>();
const treeItems = new Map<string, HTMLLIElement>();

/** Himmelsgewölbe als Eintrag unter der Sonne, ohne eigenen Aufklapp-Knopf und ohne Fokus. */
function createSkyItem(): HTMLLIElement {
  const item = document.createElement('li');
  item.setAttribute('role', 'treeitem');
  const row = document.createElement('div');
  row.className = 'tree-row';
  const spacer = document.createElement('span');
  spacer.className = 'toggle spacer';
  const label = document.createElement('label');
  label.className = 'sky-label';
  label.append(skyToggle, ' Himmelsgewölbe anzeigen');
  row.append(spacer, label);
  item.appendChild(row);
  return item;
}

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
    syncViewQuery();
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
  select.addEventListener('click', () => setFocus(node.def.id));
  row.appendChild(select);
  item.appendChild(row);
  selectButtons.set(node.def.id, select);
  treeItems.set(node.def.id, item);

  const collapsible = node.def.kind !== 'star';
  if (node.children.length === 0) {
    toggle.classList.add('spacer');
    toggle.disabled = true;
    return item;
  }

  const childList = document.createElement('ul');
  childList.setAttribute('role', 'group');
  childList.hidden = collapsible;
  for (const child of node.children) childList.appendChild(createTreeItem(child));
  item.appendChild(childList);

  if (!collapsible) {
    toggle.classList.add('spacer');
    toggle.disabled = true;
    return item;
  }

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

const skyToggle = document.createElement('input');
skyToggle.id = 'show-sky';
skyToggle.type = 'checkbox';
skyToggle.className = 'visibility';
skyToggle.checked = true;

bodyListEl.appendChild(createSkyItem());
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
const schematicLabels = new Map<string, HTMLDivElement>();
const treeOrder = flattenBodyTree(buildBodyTree(BODIES));
const labelOrder = [
  ...treeOrder.filter((def) => def.kind !== 'moon').map((def) => ({ def, layer: bodyLabelLayer })),
  ...treeOrder.filter((def) => def.kind === 'moon').map((def) => ({ def, layer: moonLabelLayer })),
];
for (const { def, layer } of labelOrder) {
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = def.name;
  layer.appendChild(label);
  labels.set(def.id, label);
  const schematicLabel = label.cloneNode(true) as HTMLDivElement;
  layer.appendChild(schematicLabel);
  schematicLabels.set(def.id, schematicLabel);
}

/** Schaltet zwischen Körperdarstellung und Schema um. Im Schema werden Bahnen, Raster, Texturen und Pfeile nicht gerendert. */
/** Das Schema-Fenster erscheint mit der Checkbox und während des Drehens mit der linken Maustaste, wie das Raster. */
function updateOverlays(dtMs: number, gesture: boolean): void {
  gridStrength = gridFade.update(dtMs, gridToggle.checked, gesture);
  schemaStrength = schemaFade.update(dtMs, schematicToggle.checked, gesture);
  schematic.object.visible = schemaStrength > 0;
  schematic.setStrength(schemaStrength);
  schematicFrame.hidden = schemaStrength <= 0;
  schematicFrame.style.opacity = String(schemaStrength);
}

renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

const touches = new Map<number, { x: number; y: number }>();
let pinchDistance: number | null = null;

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  pinchDistance = null;
  rotating = event.button === 0;
  panning = event.button === 2;
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!touches.has(event.pointerId)) return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size !== 2) return;
  const [a, b] = [...touches.values()];
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  if (pinchDistance !== null && observerLine()) {
    zoomOnObserverLine(distance - pinchDistance);
    wheelPending = true;
  }
  pinchDistance = distance;
});

for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (event) => {
    rotating = false;
    panning = false;
    fovHeld = false;
    touches.delete(event instanceof PointerEvent ? event.pointerId : -1);
    pinchDistance = null;
  });
}

renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    if (observerLine()) zoomOnObserverLine(event.deltaY);
    wheelPending = true;
  },
  { passive: true },
);

/** Darstellungsradius des Körpers in Szenen-Einheiten, so wie er gerade gezeichnet wird. */
function renderedRadius(id: string): number {
  const view = solarSystem.get(id);
  return view.def.visualRadius * view.shape.scale.x;
}

interface ObserverLine {
  readonly observer: THREE.Vector3;
  readonly focus: THREE.Vector3;
  readonly focusId: string;
}

/** Linie Beobachter → Fokus, sobald beide gesetzt und verschieden sind. Sonst folgt die Kamera dem Beobachter. */
function observerLine(): ObserverLine | null {
  if (!state.observerId || !state.focusId || state.observerId === state.focusId) return null;
  return {
    observer: solarSystem.get(state.observerId).group.getWorldPosition(new THREE.Vector3()),
    focus: solarSystem.get(state.focusId).group.getWorldPosition(new THREE.Vector3()),
    focusId: state.focusId,
  };
}

/** Versatz der Kamera entlang der Linie vom Beobachter aus, negativ zwischen Beobachter und Fokus. Nur Start und Mausrad ändern ihn. */
let lineOffset = 0;

/** Anfangsposition: im Mittelpunkt des Beobachters auf der Linie zum Fokus; ohne Linie in der bisherigen Blickrichtung. */
function placeCameraAtObserver(): void {
  if (!state.observerId) return;
  const observer = solarSystem.get(state.observerId).group.getWorldPosition(new THREE.Vector3());
  const radius = renderedRadius(state.observerId);
  const line = observerLine();
  if (line) {
    lineOffset = 0;
    camera.position.copy(line.observer);
    controls.target.copy(line.focus);
  } else {
    const view = camera.position.clone().sub(observer);
    if (view.lengthSq() === 0) view.set(0, 1, 0);
    camera.position.copy(observer).addScaledVector(view.normalize(), radius + OBSERVER_CLEARANCE);
    controls.target.copy(observer);
  }
  controls.update();
}

/** Der Beobachter steht auf dem Körper; die Kamera liegt auf der Linie Fokus → Beobachter, knapp außerhalb seiner Kugel. */
function startObserving(id: string): void {
  if (state.focusId !== id) setFocus(id);
  setObserver(id);
  placeCameraAtObserver();
}

/** Setzt die Kamera auf die Linie Beobachter → Fokus. Der Versatz bleibt, nur die Linie bewegt sich mit den Körpern. */
function placeEyeOnLine(line: ObserverLine): void {
  const direction = observerLineDirection(line.observer, line.focus);
  if (!direction) return;
  const length = observerLineLength(line.observer, line.focus);
  lineOffset = clampLineOffset(lineOffset, length, controls.maxDistance);
  const eye = eyeOnObserverLine(line.observer, direction, lineOffset);
  camera.position.set(eye.x, eye.y, eye.z);
}

/** Mausrad auf der Linie: ändert nur den Versatz, wie OrbitControls den Zoom. */
function zoomOnObserverLine(deltaY: number): void {
  const line = observerLine();
  if (!line) return;
  const length = observerLineLength(line.observer, line.focus);
  const focusRadius = renderedRadius(line.focusId);
  lineOffset = zoomLineOffset(lineOffset, length, deltaY, focusRadius, controls.maxDistance, controls.zoomSpeed);
}

/** Nahe Schnittebene: 4 × Anzeige-Radius des Beobachters, sonst 100.000 km. Nur bei Beobachter- oder Größenänderung. */
function updateCameraNear(): void {
  const observer = state.observerId ? findBody(state.observerId) : undefined;
  const near = cameraNearScene(observer ? displayRadius(observer, displayScale) : null);
  if (camera.near === near) return;
  camera.near = near;
  camera.updateProjectionMatrix();
}

function setObserver(id: string | null): void {
  state.observerId = id;
  lastObserverPosition = null;
  solarSystem.setObserved(id);
  updateCameraNear();
  fitSchematicToPair();
  syncObserverUi();
  syncViewQuery();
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

function setFocus(id: string | null, keepObserver = false): void {
  state.focusId = id;
  solarSystem.setFocused(id);
  if (state.observerId && id && id !== state.observerId) placeCameraAtObserver();
  fitSchematicToPair();
  syncViewQuery();
  syncViewQuery();
  clearDistanceChart();
  focusNoneButton.innerHTML = id ? `<u>F</u>okus lösen: ${findBody(id)?.name ?? id}` : '<u>F</u>okus lösen';
  motionEl = null;
  lastMotionText = '';
  for (const [bodyId, button] of selectButtons) button.classList.toggle('active', bodyId === id);
  if (!id) {
    if (!keepObserver) setObserver(null);
    infoEl.innerHTML = '';
    return;
  }
  const def = findBody(id);
  if (!def) return;
  revealInTree(id);
  selectButtons.get(id)?.scrollIntoView({ block: 'nearest' });
  const periodSeconds = periods.get(id);
  const eccentricity = eccentricities.get(id);
  const inclination = inclinations.get(id);
  const axialTilt = runner?.axialTiltRad(id);
  infoEl.innerHTML = `
    <h2>${def.name}</h2>
    <p>${def.description}</p>
    ${def.radiusKm === undefined ? '' : `<p>Durchmesser: ${(def.radiusKm * 2).toLocaleString('de-DE')} km</p>`}
    ${periodSeconds === undefined ? '' : `<p>Umlaufzeit: ${formatPeriod(periodSeconds)}</p>`}
    ${eccentricity === undefined ? '' : `<p>Bahnexzentrizität: ${eccentricity.toLocaleString('de-DE', { maximumFractionDigits: 4 })}</p>`}
    ${inclination === undefined ? '' : `<p>Bahnneigung: ${formatDegrees(inclination)}</p>`}
    ${axialTilt === undefined ? '' : `<p>Achsneigung: ${formatDegrees(axialTilt)}</p>`}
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

/** Klappt das Seitenpanel ein oder aus und hält den Umschalter nach. */
function setCollapsed(collapsed: boolean): void {
  document.body.classList.toggle('ui-collapsed', collapsed);
  uiToggleButton.setAttribute('aria-expanded', String(!collapsed));
  uiToggleButton.textContent = collapsed ? '»' : '«';
  uiToggleButton.title = collapsed ? 'Panel ausklappen' : 'Panel einklappen';
}

uiToggleButton.addEventListener('click', () => {
  setCollapsed(!document.body.classList.contains('ui-collapsed'));
  syncViewQuery();
});

/** Übernimmt die Sichtbarkeit aus der Szene in Baum, Auswahl und Sammel-Checkboxen. */
function syncVisibilityUi(): void {
  for (const [id, box] of visibilityBoxes) box.checked = solarSystem.isEnabled(id);
  for (const [id, button] of selectButtons) button.disabled = !solarSystem.isShown(id);
  syncKindToggle(moonsToggle, 'moon');
  if (state.focusId && !solarSystem.isShown(state.focusId)) setFocus(null, true);
  if (state.observerId && !solarSystem.isPresent(state.observerId)) setObserver(null);
}

function syncKindToggle(toggle: HTMLInputElement, kind: BodyKind): void {
  const { total, enabled } = solarSystem.kindCount(kind);
  toggle.checked = enabled === total;
  toggle.indeterminate = enabled > 0 && enabled < total;
}

moonsToggle.addEventListener('change', () => {
  solarSystem.setKindVisible('moon', moonsToggle.checked);
  syncVisibilityUi();
  syncViewQuery();
});

function formatScale(scale: number): string {
  return `${scale.toLocaleString('de-DE', { maximumSignificantDigits: 2 })}×`;
}

/** Setzt den gemeinsamen Größenfaktor und hält Schieberegler und Anzeige nach. */
function setScale(scale: number): void {
  displayScale = scale;
  scaleInput.value = String(sliderExponentFromScale(scale));
  solarSystem.setDisplayScale(scale);
  scaleLabel.textContent = formatScale(scale);
  updateCameraNear();
}

scaleInput.addEventListener('input', () => {
  setScale(scaleFromSliderExponent(Number(scaleInput.value)));
});
scaleInput.addEventListener('change', syncViewQuery);

function syncSpeed(): void {
  state.speed = sliderToSpeed(Number(speedInput.value));
  speedLabel.textContent = formatTimeScale(state.speed);
}

speedInput.addEventListener('input', syncSpeed);
speedInput.addEventListener('change', syncViewQuery);

function syncFov(): void {
  camera.fov = fovFromSliderExponent(Number(fovInput.value));
  camera.updateProjectionMatrix();
  fovLabel.textContent = formatFov(camera.fov);
}

/** Blickwinkel-Slider: gehalten mit der Maus oder kurz nach jeder Änderung (Tastatur), dann wie Zoomen. */
fovInput.addEventListener('pointerdown', () => {
  fovHeld = true;
});

fovInput.addEventListener('input', () => {
  syncFov();
  fovPending = true;
});

fovInput.addEventListener('change', syncViewQuery);

orbitsToggle.addEventListener('change', () => {
  solarSystem.setOrbitsVisible(orbitsToggle.checked);
  syncViewQuery();
});

musicToggle.addEventListener('change', () => {
  backgroundMusic.setEnabled(musicToggle.checked);
  syncViewQuery();
});

labelsToggle.addEventListener('change', () => {
  syncViewQuery();
});

skyToggle.addEventListener('change', () => {
  syncSky();
  syncViewQuery();
});

gridToggle.addEventListener('change', () => {
  if (!gridToggle.checked) gridFade.cut();
  syncViewQuery();
});

texturesToggle.addEventListener('change', () => {
  syncTextures();
  syncViewQuery();
});

/** Bewegungspfeile aller sichtbaren Körper, Länge und Richtung je Geschwindigkeit relativ zum Eltern-Körper. */
function updateArrows(): void {
  if (!debugToggle.checked || !runner) return;
  for (const def of BODIES) {
    if (!runner.hasBody(def.id)) continue;
    solarSystem.setMotion(def.id, runner.getMotion(def.id, def.parent).velocityKmPerSecond);
  }
}

/** Bildrate im Debug-Modus, aktualisiert nur, wenn sich der gerundete Wert ändert. */
function updateFps(frameMs: number): void {
  const fps = fpsCounter.push(frameMs);
  if (fps === null) return;
  const text = formatFps(fps);
  if (fpsDisplayEl.textContent !== text) fpsDisplayEl.textContent = text;
}

debugToggle.addEventListener('change', () => {
  lastDebugText = null;
  cameraPosEl.hidden = !debugToggle.checked;
  fpsDisplayEl.hidden = !debugToggle.checked;
  fpsCounter.reset();
  if (!debugToggle.checked) clearDistanceChart();
  solarSystem.setArrowsVisible(debugToggle.checked);
  solarSystem.setRotationsVisible(debugToggle.checked);
  solarSystem.setMarkersVisible(debugToggle.checked);
  updateArrows();
  updateDebug();
  syncSchematicToggle();
  syncViewQuery();
});

/** Die Schema-Ansicht gibt es nur im Debug-Modus; ohne ihn ist sie aus und ihre Checkbox ausgeblendet. */
function syncSchematicToggle(): void {
  const debug = debugToggle.checked;
  schematicLabel.hidden = !debug;
  schematicToggle.disabled = !debug;
  if (!debug) schematicToggle.checked = false;
  if (!schematicToggle.checked) schemaFade.cut();
}

function syncTextures(): void {
  solarSystem.setTexturesVisible(texturesToggle.checked);
}

function syncSky(): void {
  starfield.visible = skyToggle.checked;
  constellationLines.visible = skyToggle.checked;
}

schematicToggle.addEventListener('change', () => {
  syncSchematicToggle();
  syncViewQuery();
});

function setPaused(paused: boolean): void {
  state.paused = paused;
  pauseButton.innerHTML = state.paused ? 'Weiter (<u>P</u>)' : '<u>P</u>ause';
}

pauseButton.addEventListener('click', () => {
  setPaused(!state.paused);
  syncViewQuery();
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
  { id: 'show-textures', key: 'r' },
  { id: 'show-debug', key: 'd' },
  { id: 'show-schematic', key: 's' },
  { id: 'pause', key: 'p' },
  { id: 'reset-state', key: 'z' },
  { id: 'focus-none', key: 'f' },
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

keepScreenAwake();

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

/** Namen in der 3D-Ansicht; im Schema-Modus zusätzlich Namen im Schema-Fenster. 3D-Namen unter dem Fenster bleiben aus. */
function updateLabels(): void {
  const visible = labelsToggle.checked;
  const sky = skyToggle.checked;
  const schema = schemaStrength > 0;
  const rect = panelRect(window.innerWidth);
  for (const { label, position } of constellationLabels.values()) {
    tmp.copy(position).project(camera);
    const left = ((tmp.x + 1) / 2) * window.innerWidth;
    const top = ((-tmp.y + 1) / 2) * window.innerHeight;
    const onScreen = sky && tmp.z < 1 && !(schema && isInPanel(left, top, rect));
    placeLabel(label, onScreen, left, top);
  }
  for (const view of BODIES.map((def) => solarSystem.get(def.id))) {
    const label = labels.get(view.def.id);
    if (label) {
      view.mesh.getWorldPosition(tmp);
      tmp.project(camera);
      const left = ((tmp.x + 1) / 2) * window.innerWidth;
      const top = ((-tmp.y + 1) / 2) * window.innerHeight;
      const onScreen = visible && tmp.z < 1 && solarSystem.isShown(view.def.id) && !(schema && isInPanel(left, top, rect));
      placeLabel(label, onScreen, left, top);
    }
    const schematicLabel = schematicLabels.get(view.def.id);
    if (schematicLabel) {
      view.group.getWorldPosition(tmp).setY(0);
      tmp.project(schematicCamera);
      const left = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const top = rect.top + ((-tmp.y + 1) / 2) * rect.height;
      const onScreen =
        schema && visible && Math.abs(tmp.x) <= 1 && Math.abs(tmp.y) <= 1 && solarSystem.isShown(view.def.id);
      schematicLabel.style.opacity = String(schemaStrength);
      placeLabel(schematicLabel, onScreen, left, top);
    }
  }
}

function placeLabel(label: HTMLDivElement, onScreen: boolean, left: number, top: number): void {
  label.style.display = onScreen ? 'block' : 'none';
  if (!onScreen) return;
  label.style.left = `${left}px`;
  label.style.top = `${top}px`;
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
  syncViewQuery();
}

for (const axis of cameraAxes) {
  const input = cameraInputs[axis];
  input.addEventListener('change', () => applyCameraInput(axis));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });
}

/** Zeichnet die 3D-Ansicht vollflächig und danach das Schema-Fenster rechts, begrenzt durch den Scherenausschnitt. */
function renderSchematicPanel(): void {
  const rect = panelRect(window.innerWidth);
  const bottom = window.innerHeight - rect.top - rect.height;
  renderer.render(scene, camera);
  renderer.setViewport(rect.left, bottom, rect.width, rect.height);
  renderer.setScissor(rect.left, bottom, rect.width, rect.height);
  renderer.setScissorTest(true);
  renderer.render(scene, schematicCamera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
}

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  if (debugToggle.checked) updateFps(now - last);
  last = now;
  updateOverlays(dt * 1000, rotating || panning || wheelPending || fovHeld || fovPending);
  wheelPending = false;
  fovPending = false;

  continueDateJump();
  if (runner) {
    const requested = state.paused ? 0 : secondsFromDays(dt * state.speed);
    const current = runner;
    const result = current.advance(requested, 0, (snapshot) => solarSystem.update(snapshot, periods, true));
    solarSystem.update(current.getState(), periods, false);
    syncDateInputs();
    speedNoteEl.textContent = result.limited ? 'Zeitraffer wird durch die Rechenleistung begrenzt.' : '';
    updateMotion();
    updateDebug();
    updateArrows();
  }

  const line = observerLine();
  controls.enableRotate = !line;
  controls.enablePan = !line;
  controls.enableZoom = !line;
  controls.enableDamping = !line;
  controls.minDistance = line
    ? renderedRadius(line.focusId)
    : state.observerId
      ? renderedRadius(state.observerId)
      : DEFAULT_MIN_DISTANCE;
  if (line) {
    lastObserverPosition = null;
    controls.target.copy(line.focus);
    placeEyeOnLine(line);
  } else {
    followObserver();
    if (state.focusId) {
      const target = solarSystem.get(state.focusId).group;
      target.getWorldPosition(controls.target);
    }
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
    gridStrength,
  );
  if (schemaStrength > 0) {
    const schemaCenter = state.observerId
      ? solarSystem.get(state.observerId).group.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3();
    schematicCamera.position.x = schemaCenter.x;
    schematicCamera.position.z = schemaCenter.z;
    schematic.update({
      bodies: BODIES.map((def) => ({
        id: def.id,
        position: solarSystem.get(def.id).group.getWorldPosition(new THREE.Vector3()),
        visible: solarSystem.isShown(def.id),
        trail: orbitsToggle.checked ? solarSystem.trailPointsWorld(def.id) : null,
      })),
      eye: camera.position,
      target: controls.target,
      fovDeg: camera.fov,
      aspect: camera.aspect,
      halfExtent: schematicHalfExtent,
      near: camera.near,
      panelHeightPx: PANEL_SIZE_PX,
      link: line ? { observer: line.observer, focus: line.focus } : null,
    });
    renderSchematicPanel();
  } else {
    renderer.render(scene, camera);
  }
  updateLabels();

  requestAnimationFrame(frame);
}

solarSystem.setOrbitsVisible(orbitsToggle.checked);
setScale(displayScale);
syncTextures();
syncSky();
solarSystem.setArrowsVisible(debugToggle.checked);
solarSystem.setRotationsVisible(debugToggle.checked);
solarSystem.setMarkersVisible(debugToggle.checked);
cameraPosEl.hidden = !debugToggle.checked;
fpsDisplayEl.hidden = !debugToggle.checked;
syncSchematicToggle();
syncVisibilityUi();
void startFromSnapshot();
void loadSkyCatalog();
window.setInterval(() => {
  syncViewQuery();
  persistSimulation();
}, SYNC_INTERVAL_MS);
