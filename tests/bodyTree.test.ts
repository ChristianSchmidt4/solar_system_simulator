import { describe, expect, it } from 'vitest';
import { BODIES, SUN_ID, findBody } from '../src/simulation/bodies';
import { buildBodyTree, flattenBodyTree } from '../src/simulation/bodyTree';
import type { BodyTreeNode } from '../src/simulation/bodyTree';

function flatten(nodes: readonly BodyTreeNode[]): string[] {
  return nodes.flatMap((n) => [n.def.id, ...flatten(n.children)]);
}

describe('buildBodyTree', () => {
  it('hat die Sonne als einzige Wurzel', () => {
    const roots = buildBodyTree(BODIES);
    expect(roots.map((n) => n.def.id)).toEqual([SUN_ID]);
  });

  it('enthält jeden Körper genau einmal', () => {
    const ids = flatten(buildBodyTree(BODIES));
    expect(ids).toHaveLength(BODIES.length);
    expect(new Set(ids).size).toBe(BODIES.length);
  });

  it('hängt Monde unter ihren Planeten', () => {
    const [sun] = buildBodyTree(BODIES);
    const earth = sun!.children.find((n) => n.def.id === '399')!;
    expect(earth.children.map((n) => n.def.id)).toEqual(['301']);
    const jupiter = sun!.children.find((n) => n.def.id === '599')!;
    expect(jupiter.children.map((n) => n.def.id)).toEqual(['516', '505', '514', '501', '502', '503', '504', '506']);
  });

  it('sortiert Monde nach Bahnhalbachse zum Planeten', () => {
    const [sun] = buildBodyTree(BODIES);
    const jupiter = sun!.children.find((n) => n.def.id === '599')!;
    const distances = jupiter.children.map((n) => n.def.semiMajorAxisKm!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(jupiter.children.map((n) => n.def.id)).toEqual(['516', '505', '514', '501', '502', '503', '504', '506']);
  });

  it('weist einen Eltern-Körper zurück, der nach dem Kind steht', () => {
    const moon = findBody('301')!;
    const earth = findBody('399')!;
    expect(() => buildBodyTree([moon, earth])).toThrow(RangeError);
  });
});

describe('flattenBodyTree', () => {
  it('beginnt mit der Sonne und enthält alle Körper', () => {
    const order = flattenBodyTree(buildBodyTree(BODIES));
    expect(order[0]!.id).toBe(SUN_ID);
    expect(order).toHaveLength(BODIES.length);
  });

  it('behält die Baumreihenfolge der Monde', () => {
    const moonIds = flattenBodyTree(buildBodyTree(BODIES))
      .filter((def) => def.kind === 'moon')
      .map((def) => def.id);
    const earthMoon = moonIds.indexOf('301');
    const jupiterMoon = moonIds.indexOf('516');
    expect(earthMoon).toBeGreaterThanOrEqual(0);
    expect(earthMoon).toBeLessThan(jupiterMoon);
  });
});

describe('BodyKind', () => {
  it('klassifiziert Sonne, Planeten, Pluto und Monde', () => {
    expect(findBody('10')!.kind).toBe('star');
    expect(findBody('399')!.kind).toBe('planet');
    expect(findBody('999')!.kind).toBe('dwarf-planet');
    expect(findBody('301')!.kind).toBe('moon');
    expect(findBody('901')!.kind).toBe('moon');
  });

  it('zählt acht Planeten, zwei Zwergplaneten und 37 Monde', () => {
    const count = (kind: string): number => BODIES.filter((b) => b.kind === kind).length;
    expect(count('planet')).toBe(8);
    expect(count('dwarf-planet')).toBe(2);
    expect(count('moon')).toBe(37);
  });
});
