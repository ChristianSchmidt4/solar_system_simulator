import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../engine/src/index.js';
import { parseSnapshot } from '../src/simulation/snapshot';

const raw = JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf8')) as unknown;

describe('parseSnapshot', () => {
  it('liest das mitgelieferte Snapshot-Asset', () => {
    const { epoch, states } = parseSnapshot(raw);
    expect(Number.isFinite(epoch.tdbSecondsSinceJ2000)).toBe(true);
    expect(states.map((s) => s.bodyId).sort()).toEqual(DEFAULT_CATALOG.definitions().map((d) => d.id).sort());
  });

  it('enthält physikalisch plausible Erdposition (≈ 1 AU von der Sonne)', () => {
    const { states } = parseSnapshot(raw);
    const sun = states.find((s) => s.bodyId === '10')!;
    const earth = states.find((s) => s.bodyId === '399')!;
    const d = Math.hypot(
      earth.position.x - sun.position.x,
      earth.position.y - sun.position.y,
      earth.position.z - sun.position.z,
    );
    expect(d / 149597870.7).toBeGreaterThan(0.98);
    expect(d / 149597870.7).toBeLessThan(1.02);
  });

  it('weist ungültige Formate zurück', () => {
    expect(() => parseSnapshot(null)).toThrow();
    expect(() => parseSnapshot({ tdbSecondsSinceJ2000: 0, states: [{ id: '1', position: [1, 2], velocity: [0, 0, 0] }] })).toThrow();
    expect(() => parseSnapshot({ tdbSecondsSinceJ2000: 'x', states: [] })).toThrow();
  });
});
