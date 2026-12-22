import type { BodyDefinition } from './bodies';

export interface BodyTreeNode {
  readonly def: BodyDefinition;
  readonly children: BodyTreeNode[];
}

/**
 * Baut die Eltern-Kind-Hierarchie. Geschwister mit Bahnhalbachse (Monde) sind nach Abstand zum Eltern-Körper
 * sortiert, die übrigen behalten die Eingabereihenfolge (Planeten nach Katalog).
 */
export function buildBodyTree(bodies: readonly BodyDefinition[]): BodyTreeNode[] {
  const nodes = new Map<string, BodyTreeNode>();
  const roots: BodyTreeNode[] = [];
  for (const def of bodies) {
    const node: BodyTreeNode = { def, children: [] };
    nodes.set(def.id, node);
    if (def.parent === undefined) {
      roots.push(node);
      continue;
    }
    const parent = nodes.get(def.parent);
    if (!parent) throw new RangeError(`Eltern-Körper ${def.parent} von ${def.id} steht nicht vor dem Kind.`);
    parent.children.push(node);
  }
  for (const node of nodes.values()) {
    node.children.sort((a, b) => distanceOrder(a.def, b.def));
  }
  return roots;
}

/** Alle Körper in Baumreihenfolge (Eltern vor Kindern, Geschwister in ihrer Reihenfolge). */
export function flattenBodyTree(roots: readonly BodyTreeNode[]): BodyDefinition[] {
  return roots.flatMap((node) => [node.def, ...flattenBodyTree(node.children)]);
}

function distanceOrder(a: BodyDefinition, b: BodyDefinition): number {
  if (a.semiMajorAxisKm === undefined || b.semiMajorAxisKm === undefined) return 0;
  return a.semiMajorAxisKm - b.semiMajorAxisKm;
}
