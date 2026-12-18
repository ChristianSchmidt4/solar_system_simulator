import { describe, expect, it } from 'vitest';
import {
  FORMAT_VERSION,
  STORAGE_KEY,
  parseSavedState,
  readSavedState,
  savedStatesFor,
  writeSavedState,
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
    speedExponent: 1.5,
    fov: 35,
    paused: true,
    music: false,
    display: { orbits: false, labels: true, grid: true, textures: false, debug: false, scale: 0.5 },
    hiddenBodyIds: ['501'],
    focusId: '399',
    observerId: null,
    cameraPosition: [0, 120, 180],
    cameraTarget: [0, 0, 0],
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
  });

  it('weist Stände ohne Textur-Schalter zurück (alte Version)', () => {
    const { textures: _ignored, ...display } = sample().display;
    expect(parseSavedState({ ...sample(), version: 1, display })).toBeNull();
    expect(parseSavedState({ ...sample(), display })).toBeNull();
  });

  it('übernimmt Stände der Vorgängerversion 3 mit Originalgröße als Faktor 1 und Musik aus', () => {
    const { scale: _ignored, ...display } = sample().display;
    const { music: _music, ...rest } = sample();
    const legacy = { ...rest, version: 3, display: { ...display, realSize: false } };
    expect(parseSavedState(legacy)?.display.scale).toBe(1);
    expect(parseSavedState(legacy)?.display).not.toHaveProperty('realSize');
    expect(parseSavedState(legacy)?.music).toBe(false);
  });

  it('übernimmt Stände der Vorgängerversion 4 mit Musik aus', () => {
    const { music: _ignored, ...rest } = sample();
    expect(parseSavedState({ ...rest, version: 4 })?.music).toBe(false);
  });

  it('weist Stände der Version 2 zurück', () => {
    expect(parseSavedState({ ...sample(), version: 2 })).toBeNull();
  });

  it('weist einen Größenfaktor außerhalb von 0,1 bis 10 zurück', () => {
    expect(parseSavedState({ ...sample(), display: { ...sample().display, scale: 0.05 } })).toBeNull();
    expect(parseSavedState({ ...sample(), display: { ...sample().display, scale: 11 } })).toBeNull();
    expect(parseSavedState({ ...sample(), display: { ...sample().display, scale: Number.NaN } })).toBeNull();
  });

  it('weist fehlerhafte Felder zurück', () => {
    expect(parseSavedState(null)).toBeNull();
    expect(parseSavedState({ ...sample(), paused: 'ja' })).toBeNull();
    expect(parseSavedState({ ...sample(), epochTdbSeconds: Number.NaN })).toBeNull();
    expect(parseSavedState({ ...sample(), cameraPosition: [1, 2] })).toBeNull();
    expect(parseSavedState({ ...sample(), bodies: [{ id: '10', position: [1, 2, 3] }] })).toBeNull();
    expect(parseSavedState({ ...sample(), focusId: 42 })).toBeNull();
    expect(parseSavedState({ ...sample(), fov: Number.NaN })).toBeNull();
  });

  it('weist Stände ohne Blickwinkel zurück (alte Version)', () => {
    const { fov: _ignored, ...withoutFov } = sample();
    expect(parseSavedState({ ...withoutFov, version: 2 })).toBeNull();
    expect(parseSavedState(withoutFov)).toBeNull();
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
