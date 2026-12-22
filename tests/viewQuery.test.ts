import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, mergeViewQuery, readViewQuery, writeViewQuery } from '../src/simulation/viewQuery';
import type { ViewParams } from '../src/simulation/viewQuery';

const KNOWN = new Set(['earth', 'moon', 'mars', 'phobos']);

const VIEW: ViewParams = {
  focusSlug: 'mars',
  observerSlug: 'earth',
  speed: 1.5,
  fov: 40,
  paused: true,
  music: false,
  orbits: false,
  labels: true,
  grid: true,
  textures: false,
  sky: false,
  debug: true,
  schematic: true,
  scale: 0.5,
  collapsed: true,
  hiddenSlugs: ['moon', 'phobos'],
  offset: -0.25,
};

describe('readViewQuery', () => {
  it('liest alle Ansichtsparameter', () => {
    expect(
      readViewQuery(
        '?focus=mars&observer=earth&speed=1.5&fov=40&paused=1&music=0&orbits=0&labels=1&grid=1&textures=0&sky=0&debug=1&schematic=1&scale=0.5&collapsed=1&hidden=moon,phobos&offset=-0.25',
        KNOWN,
      ),
    ).toEqual(VIEW);
  });

  it('liest einen leeren Fokus als bewusst ohne Auswahl', () => {
    expect(readViewQuery('?focus=&observer=', KNOWN)).toEqual({ focusSlug: null, observerSlug: null });
  });

  it('lässt fehlende Parameter aus', () => {
    expect(readViewQuery('', KNOWN)).toEqual({});
    expect(readViewQuery('?x=1', KNOWN)).toEqual({});
  });

  it('verwirft ungültige Werte', () => {
    expect(
      readViewQuery('?focus=399&speed=9&fov=0&paused=yes&grid=2&scale=abc&hidden=&offset=abc', KNOWN),
    ).toEqual({ hiddenSlugs: [] });
  });

  it('verwirft unbekannte Slugs in der Ausblendliste', () => {
    expect(readViewQuery('?hidden=moon,jupiter,phobos', KNOWN)).toEqual({ hiddenSlugs: ['moon', 'phobos'] });
  });

  it('akzeptiert Grenzwerte der Schieberegler', () => {
    expect(readViewQuery('?speed=-2&fov=75&scale=10', KNOWN)).toEqual({ speed: -2, fov: 75, scale: 10 });
  });
});

describe('mergeViewQuery', () => {
  it('lässt ohne Parameter die Standardwerte stehen', () => {
    expect(mergeViewQuery(DEFAULT_VIEW, readViewQuery('', KNOWN))).toEqual(DEFAULT_VIEW);
  });

  it('überschreibt die Basis nur mit gesetzten Parametern', () => {
    expect(mergeViewQuery(DEFAULT_VIEW, readViewQuery('?grid=1&fov=30', KNOWN))).toEqual({
      ...DEFAULT_VIEW,
      grid: true,
      fov: 30,
    });
  });
});

describe('writeViewQuery', () => {
  it('schreibt alle Ansichtsparameter', () => {
    expect(writeViewQuery('', VIEW)).toBe(
      '?focus=mars&observer=earth&speed=1.5&fov=40&paused=1&music=0&orbits=0&labels=1&grid=1&textures=0&sky=0&debug=1&schematic=1&scale=0.5&collapsed=1&hidden=moon,phobos&offset=-0.25',
    );
  });

  it('lässt den Versatz weg, wenn keine Linie besteht', () => {
    expect(writeViewQuery('?offset=1', { ...VIEW, offset: null })).not.toContain('offset');
  });

  it('schreibt fehlende Auswahl als leeren Wert', () => {
    expect(writeViewQuery('?focus=earth&observer=moon', { ...VIEW, focusSlug: null, observerSlug: null })).toContain(
      '?focus=&observer=&',
    );
  });

  it('behält fremde Parameter bei', () => {
    expect(writeViewQuery('?x=1', VIEW).startsWith('?x=1&focus=mars&observer=earth')).toBe(true);
  });

  it('liest und schreibt zusammen konsistent', () => {
    expect(readViewQuery(writeViewQuery('', VIEW), KNOWN)).toEqual(VIEW);
  });
});
