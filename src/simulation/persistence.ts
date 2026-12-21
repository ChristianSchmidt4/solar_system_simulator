import type { BodyStateVector } from '../../engine/src/index.js';
import { DISPLAY_SCALE_DEFAULT, DISPLAY_SCALE_MAX, DISPLAY_SCALE_MIN } from './layout';
import { isTriple } from './snapshot';
import type { Triple } from './snapshot';

export const STORAGE_KEY = 'sonnensystem-simulator:zustand';
export const FORMAT_VERSION = 5;
/** Vorgängerversion mit `realSize`. Wird beim Laden auf `scale: 1` abgebildet. */
const LEGACY_REAL_SIZE_VERSION = 3;
/** Vorgängerversion ohne Musik-Schalter. Wird beim Laden auf `music: false` abgebildet. */
const LEGACY_MUSIC_VERSION = 4;

export interface SavedBody {
  readonly id: string;
  /** km, Ekliptik J2000. */
  readonly position: Triple;
  /** km/s, Ekliptik J2000. */
  readonly velocity: Triple;
}

export interface SavedDisplay {
  readonly orbits: boolean;
  readonly labels: boolean;
  readonly grid: boolean;
  readonly textures: boolean;
  readonly debug: boolean;
  /** Gemeinsamer Größenfaktor aller Körper (1 = Originalgröße), logarithmisch über den Slider eingestellt. */
  readonly scale: number;
  /** Schema-Ansicht. Fehlt in älteren Ständen, dann aus. Wirkt nur mit Debug-Modus. */
  readonly schematic?: boolean;
}

/**
 * Nur die Zustände, die sich nicht aus Konstanten ableiten lassen. Masse, Farbe und Größe der Körper
 * stehen im Katalog und in der Darstellung, Bahnspuren und Diagramm werden neu aufgebaut.
 */
export interface SavedState {
  readonly version: typeof FORMAT_VERSION;
  /** Simulationszeitpunkt in TDB-Sekunden seit J2000.0. */
  readonly epochTdbSeconds: number;
  readonly bodies: readonly SavedBody[];
  /** Position des Zeitraffer-Schiebereglers (Zehnerexponent). */
  readonly speedExponent: number;
  /** Vertikaler Blickwinkel der Kamera in Grad. */
  readonly fov: number;
  readonly paused: boolean;
  /** Hintergrundmusik eingeschaltet. */
  readonly music: boolean;
  readonly display: SavedDisplay;
  /** Körper, die der Nutzer selbst ausgeblendet hat. */
  readonly hiddenBodyIds: readonly string[];
  readonly focusId: string | null;
  readonly observerId: string | null;
  /** Szenen-Einheiten. */
  readonly cameraPosition: Triple;
  readonly cameraTarget: Triple;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isOptionalId(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isSavedBody(value: unknown): value is SavedBody {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Partial<Record<keyof SavedBody, unknown>>;
  return typeof body.id === 'string' && isTriple(body.position) && isTriple(body.velocity);
}

function isScale(value: unknown): value is number {
  return isFiniteNumber(value) && value >= DISPLAY_SCALE_MIN && value <= DISPLAY_SCALE_MAX;
}

function isSavedDisplay(value: unknown): value is SavedDisplay {
  if (typeof value !== 'object' || value === null) return false;
  const display = value as Partial<Record<keyof SavedDisplay, unknown>>;
  return (
    typeof display.orbits === 'boolean' &&
    typeof display.labels === 'boolean' &&
    typeof display.grid === 'boolean' &&
    typeof display.textures === 'boolean' &&
    typeof display.debug === 'boolean' &&
    isScale(display.scale) &&
    (display.schematic === undefined || typeof display.schematic === 'boolean')
  );
}

/** Hebt einen Stand der Vorgängerversion 3 (`realSize`) auf die aktuelle Version: Größenfaktor 1, Musik aus. */
function fromRealSizeVersion(saved: Partial<Record<keyof SavedState, unknown>>): unknown {
  const { display } = saved;
  if (typeof display !== 'object' || display === null) return null;
  const { realSize: _ignored, ...rest } = display as Record<string, unknown>;
  return { ...saved, version: FORMAT_VERSION, display: { ...rest, scale: DISPLAY_SCALE_DEFAULT }, music: false };
}

/** Hebt einen Stand der Vorgängerversion 4 auf die aktuelle Version: Musik ist aus. */
function fromMusicVersion(saved: Partial<Record<keyof SavedState, unknown>>): unknown {
  return { ...saved, version: FORMAT_VERSION, music: false };
}

function migrate(raw: Partial<Record<keyof SavedState, unknown>>): unknown {
  if (raw.version === LEGACY_REAL_SIZE_VERSION) return fromRealSizeVersion(raw);
  if (raw.version === LEGACY_MUSIC_VERSION) return fromMusicVersion(raw);
  return raw;
}

/** Prüft gespeicherte Daten. Liefert `null`, wenn sie fehlen, von einer anderen Version stammen oder fehlerhaft sind. */
export function parseSavedState(json: unknown): SavedState | null {
  if (typeof json !== 'object' || json === null) return null;
  const raw = json as Partial<Record<keyof SavedState, unknown>>;
  const migrated = migrate(raw);
  if (typeof migrated !== 'object' || migrated === null) return null;
  const saved = migrated as Partial<Record<keyof SavedState, unknown>>;
  const valid =
    saved.version === FORMAT_VERSION &&
    isFiniteNumber(saved.epochTdbSeconds) &&
    Array.isArray(saved.bodies) &&
    saved.bodies.every(isSavedBody) &&
    isFiniteNumber(saved.speedExponent) &&
    isFiniteNumber(saved.fov) &&
    typeof saved.paused === 'boolean' &&
    typeof saved.music === 'boolean' &&
    isSavedDisplay(saved.display) &&
    Array.isArray(saved.hiddenBodyIds) &&
    saved.hiddenBodyIds.every((id) => typeof id === 'string') &&
    isOptionalId(saved.focusId) &&
    isOptionalId(saved.observerId) &&
    isTriple(saved.cameraPosition) &&
    isTriple(saved.cameraTarget);
  return valid ? (saved as unknown as SavedState) : null;
}

/** Zustände der angegebenen Körper aus dem gespeicherten Stand. `null`, wenn einer davon fehlt. */
export function savedStatesFor(saved: SavedState, bodyIds: readonly string[]): BodyStateVector[] | null {
  const byId = new Map(saved.bodies.map((body) => [body.id, body]));
  const states: BodyStateVector[] = [];
  for (const id of bodyIds) {
    const body = byId.get(id);
    if (!body) return null;
    const [px, py, pz] = body.position;
    const [vx, vy, vz] = body.velocity;
    states.push({ bodyId: id, position: { x: px, y: py, z: pz }, velocity: { x: vx, y: vy, z: vz } });
  }
  return states;
}

export function readSavedState(storage: Pick<Storage, 'getItem'>): SavedState | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw === null ? null : parseSavedState(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Schreibt den Zustand. Ist der Speicher gesperrt oder voll, bleibt die Anwendung ohne Persistenz lauffähig. */
export function writeSavedState(storage: Pick<Storage, 'setItem'>, state: SavedState): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Kein Speicherplatz oder gesperrter Speicher: der Zustand wird beim nächsten Versuch erneut geschrieben.
  }
}
