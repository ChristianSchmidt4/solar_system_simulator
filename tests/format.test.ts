import { describe, expect, it } from 'vitest';
import { formatDistance, formatPeriod, formatSpeed, formatVectorKm, parseKm } from '../src/simulation/format';

const DAY = 86400;

describe('formatDistance', () => {
  it('gibt Entfernungen mit Zehnerpotenz in 3er-Schritten an', () => {
    expect(formatDistance(149597870.7)).toBe('149,60 · 10⁶ km');
    expect(formatDistance(384400)).toBe('384,40 · 10³ km');
    expect(formatDistance(9376)).toBe('9,38 · 10³ km');
    expect(formatDistance(1.2e9)).toBe('1,20 · 10⁹ km');
  });

  it('zeigt Entfernungen unter 1000 km ohne Zehnerpotenz und ohne Nachkommastellen', () => {
    expect(formatDistance(512)).toBe('512 km');
    expect(formatDistance(999)).toBe('999 km');
    expect(formatDistance(0)).toBe('0 km');
  });

  it('wechselt an der Grenze von 1000 km zur nächsten Zehnerpotenz', () => {
    expect(formatDistance(1000)).toBe('1,00 · 10³ km');
    expect(formatDistance(1e6)).toBe('1,00 · 10⁶ km');
  });

  it('behält das Vorzeichen bei', () => {
    expect(formatDistance(-384400)).toBe('-384,40 · 10³ km');
  });
});

describe('formatVectorKm', () => {
  it('nutzt für alle drei Koordinaten dieselbe Zehnerpotenz', () => {
    expect(formatVectorKm(-149597870.7, 12340000, -520000)).toEqual({
      unit: '· 10⁶ km',
      x: '-149,60',
      y: '12,34',
      z: '-0,52',
    });
  });

  it('nutzt km ohne Zehnerpotenz, wenn alle Werte klein sind', () => {
    expect(formatVectorKm(512, -7, 0)).toEqual({ unit: 'km', x: '512', y: '-7', z: '0' });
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
    expect(parseKm('1e')).toBeNull();
    expect(parseKm('abc km')).toBeNull();
  });

  it('liest Einheiten T km, Mio. km und Mrd. km', () => {
    expect(parseKm('384,4 T km')).toBe(384400);
    expect(parseKm('149,6 Mio. km')).toBe(149600000);
    expect(parseKm('1,5 Mrd. km')).toBe(1.5e9);
  });

  it('liest Zehnerpotenzen in verschiedenen Schreibweisen', () => {
    expect(parseKm('149,60 · 10⁶ km')).toBe(149600000);
    expect(parseKm('149,60 · 10^6')).toBe(149600000);
    expect(parseKm('1,5 x 10^-3')).toBeCloseTo(0.0015, 12);
    expect(parseKm('1.5E6')).toBe(1500000);
    expect(parseKm('2e-3')).toBeCloseTo(0.002, 12);
    expect(parseKm('10^6')).toBe(1e6);
  });

  it('liest Leerzeichen als Tausendertrenner und akzeptiert geschütztes Leerzeichen', () => {
    expect(parseKm('149 597 871')).toBe(149597871);
    expect(parseKm('149\u00a0597\u00a0870,7 km')).toBe(149597870.7);
  });
});

describe('formatSpeed', () => {
  it('nutzt zwei Nachkommastellen und Komma', () => {
    expect(formatSpeed(29.7833)).toBe('29,78 km/s');
    expect(formatSpeed(0.5)).toBe('0,50 km/s');
  });

  it('nutzt Zehnerpotenzen in 3er-Schritten ab 1000 km/s', () => {
    expect(formatSpeed(1500)).toBe('1,50 · 10³ km/s');
    expect(formatSpeed(-2000)).toBe('-2,00 · 10³ km/s');
  });
});
