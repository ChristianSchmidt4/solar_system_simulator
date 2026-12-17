import { describe, expect, it } from 'vitest';
import {
  addSeconds,
  differenceSeconds,
  epochFromJulianDateTdb,
  epochFromTdbSeconds,
  epochFromUtc,
  epochToJulianDateTdb,
  epochToUtc,
  taiMinusUtcSeconds,
  tdbMinusTtSeconds,
  toEpoch,
} from '../../src/time/Epoch.js';
import { formatJulianDateTdb } from '../../src/time/JulianDateFormat.js';

describe('Zeitmodell', () => {
  it('J2000.0 TDB entspricht 0 s und JD 2451545.0', () => {
    const e = epochFromJulianDateTdb(2451545);
    expect(e.tdbSecondsSinceJ2000).toBe(0);
    expect(epochToJulianDateTdb(e)).toBe(2451545);
  });

  it('rechnet UTC nach TDB um: 2000-01-01T12:00:00Z ist TT − 64,184 s später als J2000.0', () => {
    // 1 Jan 2000: TAI−UTC = 32 s, TT−TAI = 32,184 s ⇒ TT = UTC + 64,184 s; TDB−TT ≈ −0,00007 s
    const e = epochFromUtc(new Date('2000-01-01T12:00:00Z'));
    expect(e.tdbSecondsSinceJ2000).toBeCloseTo(64.184, 3);
  });

  it('berücksichtigt Schaltsekunden (TAI−UTC)', () => {
    expect(taiMinusUtcSeconds(Date.parse('1998-12-31T23:59:59Z'))).toBe(31);
    expect(taiMinusUtcSeconds(Date.parse('1999-01-01T00:00:00Z'))).toBe(32);
    expect(taiMinusUtcSeconds(Date.parse('2016-12-31T23:59:59Z'))).toBe(36);
    expect(taiMinusUtcSeconds(Date.parse('2017-01-01T00:00:00Z'))).toBe(37);
    expect(taiMinusUtcSeconds(Date.parse('2030-01-01T00:00:00Z'))).toBe(37);
  });

  it('der UTC-Abstand über eine Schaltsekunde beträgt in TDB eine Sekunde mehr', () => {
    const a = epochFromUtc(new Date('2016-12-31T23:59:59Z'));
    const b = epochFromUtc(new Date('2017-01-01T00:00:00Z'));
    expect(differenceSeconds(b, a)).toBeCloseTo(2, 4);
  });

  it('TDB − TT bleibt unter 2 ms', () => {
    for (let d = 0; d < 366; d += 7) {
      expect(Math.abs(tdbMinusTtSeconds(d * 86400))).toBeLessThan(0.002);
    }
  });

  it('weist UTC vor 1972 und ungültige Werte ab', () => {
    expect(() => epochFromUtc(new Date('1960-01-01T00:00:00Z'))).toThrow(RangeError);
    expect(() => epochFromUtc(new Date('invalid'))).toThrow(RangeError);
    expect(() => epochFromTdbSeconds(Number.NaN)).toThrow(RangeError);
  });

  it('UTC-Hin- und Rückumrechnung ist konsistent', () => {
    for (const iso of ['2000-01-01T12:00:00.000Z', '2012-06-30T23:59:59.500Z', '2026-12-16T00:00:00.000Z']) {
      expect(epochToUtc(epochFromUtc(new Date(iso))).toISOString()).toBe(iso);
    }
  });

  it('toEpoch behandelt Date als UTC und Epoch als TDB', () => {
    const e = epochFromTdbSeconds(123.5);
    expect(toEpoch(e).tdbSecondsSinceJ2000).toBe(123.5);
    expect(toEpoch(new Date('2000-01-01T12:00:00Z')).tdbSecondsSinceJ2000).toBeCloseTo(64.184, 3);
  });

  it('Epochen sind unveränderlich; addSeconds erzeugt eine neue', () => {
    const e = epochFromTdbSeconds(10);
    expect(Object.isFrozen(e)).toBe(true);
    expect(addSeconds(e, 5).tdbSecondsSinceJ2000).toBe(15);
    expect(e.tdbSecondsSinceJ2000).toBe(10);
  });

  it('formatiert das JD ohne Verlust von Sekundenbruchteilen', () => {
    expect(formatJulianDateTdb(epochFromTdbSeconds(0))).toBe('2451545.000000000000');
    expect(formatJulianDateTdb(epochFromTdbSeconds(86400 * 0.5))).toBe('2451545.500000000000');
    expect(formatJulianDateTdb(epochFromTdbSeconds(-43200))).toBe('2451544.500000000000');
    // 0,0346 s ≈ 4,0e-7 Tage
    expect(formatJulianDateTdb(epochFromTdbSeconds(0.0345600))).toBe('2451545.000000400000');
    expect(formatJulianDateTdb(epochFromTdbSeconds(86400 - 1e-9))).toBe('2451546.000000000000');
  });
});
