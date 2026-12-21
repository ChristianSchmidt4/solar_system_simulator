import { describe, expect, it } from 'vitest';
import {
  FORMAT_VERSION,
  STORAGE_KEY,
  VIEW_STORAGE_KEY,
  parseSavedState,
  readSavedState,
  readSavedView,
  savedStatesFor,
  writeSavedState,
  writeSavedView,
} from '../src/simulation/persistence';
import type { SavedState } from '../src/simulation/persistence';

function sample(overrides: Partial<SavedState> = {}): SavedState {
  return {
    version: FORMAT_VERSION,
    epochTdbSeconds: 1.5e8,
    bodies: [
      { id: '10', position: [1, 2, 3], velocity: [0.1, 0.2, 0.3] },
      { id: '399', position: [4, 5, 6], velocity: [0.4, 0.5, 0.6] },
    ],
    ...overrides,
  };
}

class MemoryStorage {
  private readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

describe('parseSavedState', () => {
  it('übernimmt einen gültigen Stand unverändert', () => {
    const saved = sample();
    expect(parseSavedState(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it('weist eine andere Format-Version zurück', () => {
    expect(parseSavedState({ ...sample(), version: FORMAT_VERSION + 1 })).toBeNull();
    expect(parseSavedState({ ...sample(), version: FORMAT_VERSION - 1 })).toBeNull();
  });

  it('weist fehlerhafte Felder zurück', () => {
    expect(parseSavedState(null)).toBeNull();
    expect(parseSavedState({ ...sample(), epochTdbSeconds: Number.NaN })).toBeNull();
    expect(parseSavedState({ ...sample(), bodies: [{ id: '10', position: [1, 2, 3] }] })).toBeNull();
    expect(parseSavedState({ ...sample(), bodies: [{ id: 10, position: [1, 2, 3], velocity: [0, 0, 0] }] })).toBeNull();
  });
});

describe('savedStatesFor', () => {
  it('liefert die Zustände in der angefragten Reihenfolge', () => {
    const states = savedStatesFor(sample(), ['399', '10']);
    expect(states).toEqual([
      { bodyId: '399', position: { x: 4, y: 5, z: 6 }, velocity: { x: 0.4, y: 0.5, z: 0.6 } },
      { bodyId: '10', position: { x: 1, y: 2, z: 3 }, velocity: { x: 0.1, y: 0.2, z: 0.3 } },
    ]);
  });

  it('liefert null, wenn ein Körper fehlt', () => {
    expect(savedStatesFor(sample(), ['10', '499'])).toBeNull();
  });
});

describe('Speicher', () => {
  it('schreibt und liest denselben Stand', () => {
    const storage = new MemoryStorage();
    writeSavedState(storage, sample());
    expect(readSavedState(storage)).toEqual(sample());
  });

  it('liefert null bei fehlendem oder defektem Eintrag', () => {
    const storage = new MemoryStorage();
    expect(readSavedState(storage)).toBeNull();
    storage.setItem(STORAGE_KEY, '{kaputt');
    expect(readSavedState(storage)).toBeNull();
  });

  it('bricht beim Schreiben nicht ab, wenn der Speicher abgelehnt wird', () => {
    const storage = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(() => writeSavedState(storage, sample())).not.toThrow();
  });
});

describe('gespeicherte Ansicht', () => {
  it('schreibt und liest den Query-Text', () => {
    const storage = new MemoryStorage();
    writeSavedView(storage, '?focus=mars&grid=1');
    expect(readSavedView(storage)).toBe('?focus=mars&grid=1');
  });

  it('liefert null bei fehlendem, defektem oder fremd versioniertem Eintrag', () => {
    const storage = new MemoryStorage();
    expect(readSavedView(storage)).toBeNull();
    storage.setItem(VIEW_STORAGE_KEY, '{kaputt');
    expect(readSavedView(storage)).toBeNull();
    storage.setItem(VIEW_STORAGE_KEY, JSON.stringify({ version: 99, query: '?grid=1' }));
    expect(readSavedView(storage)).toBeNull();
  });

  it('bricht beim Schreiben nicht ab, wenn der Speicher abgelehnt wird', () => {
    const storage = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(() => writeSavedView(storage, '?grid=1')).not.toThrow();
  });
});
