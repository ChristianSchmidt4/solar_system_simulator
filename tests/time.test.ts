import { describe, expect, it } from 'vitest';
import { epochFromUtc } from '../engine/src/index.js';
import { formatSimDate, formatTimeScale, secondsFromDays, showsTimeOfDay, sliderToSpeed } from '../src/simulation/time';

describe('secondsFromDays', () => {
  it('rechnet Tage in SI-Sekunden um', () => {
    expect(secondsFromDays(1)).toBe(86400);
    expect(secondsFromDays(0.5)).toBe(43200);
  });
});

describe('sliderToSpeed', () => {
  it('bildet den Slider exponentiell auf 0,01 bis 1000 Tage/s ab', () => {
    expect(sliderToSpeed(-2)).toBeCloseTo(0.01, 12);
    expect(sliderToSpeed(0)).toBe(1);
    expect(sliderToSpeed(3)).toBeCloseTo(1000, 9);
  });
});

describe('formatTimeScale', () => {
  it('zeigt ab einem Tag pro Sekunde Tage an', () => {
    expect(formatTimeScale(1)).toBe('1 Tage/s');
    expect(formatTimeScale(20)).toBe('20 Tage/s');
  });

  it('zeigt darunter Stunden pro Sekunde an', () => {
    expect(formatTimeScale(0.5)).toBe('12 Std/s');
  });

  it('zeigt bei sehr kleinem Zeitraffer Minuten pro Sekunde an', () => {
    expect(formatTimeScale(0.01)).toBe('14,4 Min/s');
  });
});

describe('formatSimDate', () => {
  it('gibt das UTC-Datum der Epoche deutsch formatiert aus', () => {
    const epoch = epochFromUtc(new Date(Date.UTC(2026, 11, 16, 12)));
    expect(formatSimDate(epoch)).toBe('16. Dezember 2026');
  });

  it('hängt die Uhrzeit HH:mm an, wenn gewünscht', () => {
    const epoch = epochFromUtc(new Date(Date.UTC(2026, 11, 16, 9, 5)));
    expect(formatSimDate(epoch, true)).toBe('16. Dezember 2026, 09:05');
  });
});

describe('showsTimeOfDay', () => {
  it('zeigt die Uhrzeit erst unter 2 Std/s', () => {
    expect(showsTimeOfDay(2 / 24)).toBe(false);
    expect(showsTimeOfDay(2 / 24 - 0.001)).toBe(true);
    expect(showsTimeOfDay(0.01)).toBe(true);
    expect(showsTimeOfDay(1)).toBe(false);
  });
});
