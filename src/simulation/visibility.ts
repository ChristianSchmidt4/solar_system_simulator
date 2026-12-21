import type { BodyDefinition, BodyKind } from './bodies';

/** Sichtbarkeitswünsche je Körper. Wirkt nur auf die Darstellung, nie auf die Berechnung. */
export class BodyVisibility {
  private readonly disabled = new Set<string>();
  private readonly byId: ReadonlyMap<string, BodyDefinition>;

  constructor(bodies: readonly BodyDefinition[]) {
    this.byId = new Map(bodies.map((def) => [def.id, def]));
  }

  /** Die eigene Einstellung, unabhängig von den Vorfahren. */
  isEnabled(id: string): boolean {
    return !this.disabled.has(id);
  }

  /**
   * Wirkt auf den Körper und alle Nachkommen, etwa die Monde eines Planeten.
   * Nachkommen in `keep` (Fokus, Beobachter) bleiben beim Ausschalten eines Vorfahren eingeschaltet.
   */
  setEnabled(id: string, enabled: boolean, keep: ReadonlySet<string> = new Set()): void {
    for (const def of this.byId.values()) {
      if (def.id !== id && !this.ancestors(def.id).includes(id)) continue;
      if (!enabled && def.id !== id && keep.has(def.id)) continue;
      if (enabled) this.disabled.delete(def.id);
      else this.disabled.add(def.id);
    }
  }

  setKindEnabled(kind: BodyKind, enabled: boolean): void {
    for (const def of this.byId.values()) {
      if (def.kind === kind) this.setEnabled(def.id, enabled);
    }
  }

  kindCount(kind: BodyKind): { total: number; enabled: number } {
    let total = 0;
    let enabled = 0;
    for (const def of this.byId.values()) {
      if (def.kind !== kind) continue;
      total++;
      if (this.isEnabled(def.id)) enabled++;
    }
    return { total, enabled };
  }

  /** Die Sonne vererbt ihre Einstellung nicht an die Planeten, nur ihre eigene Kugel wird ausgeblendet. */
  private ancestors(id: string): string[] {
    const result: string[] = [];
    for (let parent = this.byId.get(id)?.parent; parent !== undefined; parent = this.byId.get(parent)?.parent) {
      if (this.byId.get(parent)?.kind === 'star') break;
      result.push(parent);
    }
    return result;
  }
}
