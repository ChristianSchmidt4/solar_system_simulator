import type { BodyDefinition } from './bodies';

export interface BodyTreeNode {
  readonly def: BodyDefinition;
  readonly children: BodyTreeNode[];
}

/** Baut die Eltern-Kind-Hierarchie. Die Reihenfolge der Geschwister entspricht der Eingabereihenfolge. */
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
  return roots;
}
