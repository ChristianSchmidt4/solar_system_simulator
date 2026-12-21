import type { BodyStateVector } from '../../engine/src/index.js';
import { isTriple } from './snapshot';
import type { Triple } from './snapshot';

export const STORAGE_KEY = 'sonnensystem-simulator:zustand';
export const FORMAT_VERSION = 6;

export interface SavedBody {
  readonly id: string;
  /** km, Ekliptik J2000. */
  readonly position: Triple;
  /** km/s, Ekliptik J2000. */
  readonly velocity: Triple;
}

/**
 * Nur der Simulationszustand. Ansicht und Darstellung stehen in der Adresse (`viewQuery.ts`),
 * Masse, Farbe und Größe der Körper folgen aus dem Katalog.
 */
export interface SavedState {
  readonly version: typeof FORMAT_VERSION;
  /** Simulationszeitpunkt in TDB-Sekunden seit J2000.0. */
  readonly epochTdbSeconds: number;
  readonly bodies: readonly SavedBody[];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isSavedBody(value: unknown): value is SavedBody {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Partial<Record<keyof SavedBody, unknown>>;
  return typeof body.id === 'string' && isTriple(body.position) && isTriple(body.velocity);
}

/** Prüft gespeicherte Daten. Liefert `null`, wenn sie fehlen, von einer anderen Version stammen oder fehlerhaft sind. */
export function parseSavedState(json: unknown): SavedState | null {
  if (typeof json !== 'object' || json === null) return null;
  const saved = json as Partial<Record<keyof SavedState, unknown>>;
  const valid =
    saved.version === FORMAT_VERSION &&
    isFiniteNumber(saved.epochTdbSeconds) &&
    Array.isArray(saved.bodies) &&
    saved.bodies.every(isSavedBody);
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

export const VIEW_STORAGE_KEY = 'sonnensystem-simulator:ansicht';
export const VIEW_FORMAT_VERSION = 1;

/** Gespeicherte Ansicht als Query-Text, so wie sie in der Adresse steht. Prüfung erfolgt beim Lesen der Query. */
export function readSavedView(storage: Pick<Storage, 'getItem'>): string | null {
  try {
    const raw = storage.getItem(VIEW_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Partial<Record<'version' | 'query', unknown>> | null;
    return parsed?.version === VIEW_FORMAT_VERSION && typeof parsed.query === 'string' ? parsed.query : null;
  } catch {
    return null;
  }
}

export function writeSavedView(storage: Pick<Storage, 'setItem'>, query: string): void {
  try {
    storage.setItem(VIEW_STORAGE_KEY, JSON.stringify({ version: VIEW_FORMAT_VERSION, query }));
  } catch {
    // Kein Speicherplatz oder gesperrter Speicher: die Ansicht wird bei der nächsten Änderung erneut geschrieben.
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
