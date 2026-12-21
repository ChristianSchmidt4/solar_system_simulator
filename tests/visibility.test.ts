import { describe, expect, it } from 'vitest';
import { BODIES, findBody } from '../src/simulation/bodies';
import { BodyVisibility } from '../src/simulation/visibility';

describe('BodyVisibility', () => {
  it('ist zu Beginn alles eingeschaltet', () => {
    const visibility = new BodyVisibility(BODIES);
    for (const def of BODIES) expect(visibility.isEnabled(def.id)).toBe(true);
  });

  it('schaltet beim Abschalten eines Planeten auch dessen Monde ab', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('599', false);
    expect(visibility.isEnabled('599')).toBe(false);
    expect(visibility.isEnabled('501')).toBe(false);
    expect(visibility.isEnabled('504')).toBe(false);
    expect(visibility.isEnabled('399')).toBe(true);
    expect(visibility.isEnabled('10')).toBe(true);
  });

  it('blendet beim Wiedereinschalten des Planeten auch alle Monde wieder ein', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('599', false);
    visibility.setEnabled('599', true);
    for (const id of ['501', '502', '503', '504']) expect(visibility.isEnabled(id)).toBe(true);
    expect(visibility.isEnabled('501')).toBe(true);
  });

  it('lässt Nachkommen in der Ausnahmeliste beim Ausschalten des Vorfahren eingeschaltet', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('599', false, new Set(['503']));
    expect(visibility.isEnabled('599')).toBe(false);
    expect(visibility.isEnabled('503')).toBe(true);
    expect(visibility.isEnabled('501')).toBe(false);
  });

  it('schaltet einen ausgenommenen Nachkommen trotzdem direkt ab', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('503', false, new Set(['503']));
    expect(visibility.isEnabled('503')).toBe(false);
  });

  it('wirkt bei Monden nicht auf den Planeten und die Geschwister', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('301', false);
    expect(visibility.isEnabled('399')).toBe(true);
    expect(visibility.isEnabled('301')).toBe(false);
    expect(visibility.isEnabled('302')).toBe(true);
  });

  it('schaltet alle Körper einer Art gemeinsam', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setKindEnabled('moon', false);
    for (const def of BODIES.filter((b) => b.kind === 'moon')) expect(visibility.isEnabled(def.id)).toBe(false);
    expect(visibility.isEnabled('599')).toBe(true);
    expect(visibility.isEnabled('999')).toBe(true);
  });

  it('zählt die eigenen Einstellungen je Art', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('301', false);
    expect(visibility.kindCount('moon')).toEqual({ total: 37, enabled: 36 });
    visibility.setKindEnabled('moon', false);
    expect(visibility.kindCount('moon')).toEqual({ total: 37, enabled: 0 });
  });

  it('hält den Zwergplaneten getrennt von den Monden', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setKindEnabled('dwarf-planet', false);
    expect(visibility.isEnabled(findBody('999')!.id)).toBe(false);
    expect(visibility.isEnabled('599')).toBe(true);
    expect(visibility.kindCount('moon')).toEqual({ total: 37, enabled: 34 });
  });

  it('blendet die Sonne aus, ohne ihre Planeten zu verbergen', () => {
    const visibility = new BodyVisibility(BODIES);
    visibility.setEnabled('10', false);
    expect(visibility.isEnabled('10')).toBe(false);
    expect(visibility.isEnabled('399')).toBe(true);
    expect(visibility.isEnabled('599')).toBe(true);
  });
});
