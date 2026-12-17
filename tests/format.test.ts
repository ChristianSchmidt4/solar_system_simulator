import { describe, expect, it } from 'vitest';
import { formatDistance, formatKm, formatPeriod, formatSignedDistance, formatSpeed, parseKm } from '../src/simulation/format';

const DAY = 86400;

describe('formatDistance', () => {
  it('gibt Entfernungen in Mio. km mit zwei Nachkommastellen an', () => {
    expect(formatDistance(149597870.7)).toBe('149,60 Mio. km');
  });

  it('nutzt für Monddistanzen Tausend km', () => {
    expect(formatDistance(384400)).toBe('384,40 T km');
    expect(formatDistance(9376)).toBe('9,38 T km');
  });

  it('zeigt sehr kleine Entfernungen in km ohne Nachkommastellen', () => {
    expect(formatDistance(512)).toBe('512 km');
  });
});

describe('formatPeriod', () => {
  it('gibt Umlaufzeiten bis 500 Tage in Tagen an', () => {
    expect(formatPeriod(88 * DAY)).toBe('88 Tage');
    expect(formatPeriod(500 * DAY)).toBe('500 Tage');
  });

  it('wechselt ab mehr als 500 Tagen zu Jahren', () => {
    expect(formatPeriod(501 * DAY)).toBe('1,37 Jahre');
    expect(formatPeriod(4332.6 * DAY)).toBe('11,86 Jahre');
  });
});

describe('formatSignedDistance', () => {
  it('formatiert Koordinaten adaptiv mit Vorzeichen', () => {
    expect(formatSignedDistance(-384400)).toBe('-384,40 T km');
    expect(formatSignedDistance(-149597870.7)).toBe('-149,60 Mio. km');
    expect(formatSignedDistance(512)).toBe('512 km');
    expect(formatSignedDistance(0)).toBe('0 km');
  });
});

describe('formatKm', () => {
  it('zeigt ganze km mit Tausenderpunkten', () => {
    expect(formatKm(149597870.7)).toBe('149.597.871');
    expect(formatKm(-384400)).toBe('-384.400');
  });
});

describe('parseKm', () => {
  it('liest Zahlen mit Punkt oder Komma als Dezimaltrennzeichen', () => {
    expect(parseKm('1234,5')).toBe(1234.5);
    expect(parseKm('1234.5')).toBe(1234.5);
    expect(parseKm('-7')).toBe(-7);
  });

  it('liest Tausenderpunkte und optionales Einheitenwort', () => {
    expect(parseKm('149.597.871')).toBe(149597871);
    expect(parseKm('149.597.870,7 km')).toBe(149597870.7);
    expect(parseKm('  -384.400  ')).toBe(-384400);
  });

  it('lehnt ungültige Eingaben ab', () => {
    expect(parseKm('')).toBeNull();
    expect(parseKm('abc')).toBeNull();
    expect(parseKm('1,2,3')).toBeNull();
    expect(parseKm('1e6')).toBeNull();
  });
});

describe('formatSpeed', () => {
  it('nutzt zwei Nachkommastellen und Komma', () => {
    expect(formatSpeed(29.7833)).toBe('29,78 km/s');
  });
});
