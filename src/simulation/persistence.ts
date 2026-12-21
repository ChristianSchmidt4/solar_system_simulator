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

/** Schreibt den Zustand. Ist der Speicher gesperrt oder voll, bleibt die Anwendung ohne Persistenz lauffähig. */
export function writeSavedState(storage: Pick<Storage, 'setItem'>, state: SavedState): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Kein Speicherplatz oder gesperrter Speicher: der Zustand wird beim nächsten Versuch erneut geschrieben.
  }
}
