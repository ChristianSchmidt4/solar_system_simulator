import { describe, expect, it } from 'vitest';
import { readViewQuery, writeViewQuery } from '../src/simulation/viewQuery';

const KNOWN = new Set(['earth', 'moon', 'mars']);

describe('readViewQuery', () => {
  it('liest Fokus und Beobachter', () => {
    expect(readViewQuery('?focus=earth&observer=moon', KNOWN)).toEqual({ focusSlug: 'earth', observerSlug: 'moon' });
  });

  it('ignoriert unbekannte Slugs und fehlende Parameter', () => {
    expect(readViewQuery('?focus=399', KNOWN)).toEqual({ focusSlug: null, observerSlug: null });
    expect(readViewQuery('', KNOWN)).toEqual({ focusSlug: null, observerSlug: null });
  });
});

describe('writeViewQuery', () => {
  it('setzt Fokus und Beobachter', () => {
    expect(writeViewQuery('', { focusSlug: 'earth', observerSlug: 'moon' })).toBe('?focus=earth&observer=moon');
  });

  it('entfernt Parameter für leere Werte', () => {
    expect(writeViewQuery('?focus=earth&observer=moon', { focusSlug: null, observerSlug: null })).toBe('');
  });

  it('behält fremde Parameter bei', () => {
    expect(writeViewQuery('?x=1&focus=mars', { focusSlug: 'earth', observerSlug: null })).toBe('?x=1&focus=earth');
  });

  it('liest und schreibt zusammen konsistent', () => {
    const view = { focusSlug: 'mars', observerSlug: 'earth' };
    expect(readViewQuery(writeViewQuery('', view), KNOWN)).toEqual(view);
  });
});
