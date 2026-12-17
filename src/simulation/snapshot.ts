import { epochFromTdbSeconds } from '../../engine/src/index.js';
import type { BodyStateVector, Epoch } from '../../engine/src/index.js';

export interface InitialStates {
  readonly epoch: Epoch;
  readonly states: BodyStateVector[];
}

export type Triple = [number, number, number];

export function isTriple(value: unknown): value is Triple {
  return Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
}

/** Prüft und wandelt das von `npm run snapshot` erzeugte JSON in Engine-Zustände um. */
export function parseSnapshot(json: unknown): InitialStates {
  const root = json as { tdbSecondsSinceJ2000?: unknown; states?: unknown } | null;
  if (!root || typeof root.tdbSecondsSinceJ2000 !== 'number' || !Array.isArray(root.states)) {
    throw new Error('Ungültiges Snapshot-Format.');
  }
  const states = root.states.map((entry: { id?: unknown; position?: unknown; velocity?: unknown }) => {
    if (typeof entry?.id !== 'string' || !isTriple(entry.position) || !isTriple(entry.velocity)) {
      throw new Error('Ungültiger Zustand im Snapshot.');
    }
    const [px, py, pz] = entry.position;
    const [vx, vy, vz] = entry.velocity;
    return { bodyId: entry.id, position: { x: px, y: py, z: pz }, velocity: { x: vx, y: vy, z: vz } };
  });
  return { epoch: epochFromTdbSeconds(root.tdbSecondsSinceJ2000), states };
}

export async function loadSnapshot(url: string, signal?: AbortSignal): Promise<InitialStates> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Snapshot nicht ladbar (HTTP ${response.status}).`);
  return parseSnapshot(await response.json());
}
