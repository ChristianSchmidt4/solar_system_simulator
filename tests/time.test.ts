import { describe, expect, it } from 'vitest';
import { formatTimeScale, secondsFromDays, showsTimeOfDay, sliderToSpeed } from '../src/simulation/time';

describe('secondsFromDays', () => {
  it('rechnet Tage in SI-Sekunden um', () => {
    expect(secondsFromDays(1)).toBe(86400);
    expect(secondsFromDays(0.5)).toBe(43200);
  });
});

describe('sliderToSpeed', () => {
  it('bildet den Slider exponentiell auf ca. 1 Min/s bis 1000 Tage/s ab', () => {
    expect(sliderToSpeed(-3.16) * 1440).toBeCloseTo(1, 1);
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

describe('showsTimeOfDay', () => {
  it('zeigt die Uhrzeit erst unter 2 Std/s', () => {
    expect(showsTimeOfDay(2 / 24)).toBe(false);
    expect(showsTimeOfDay(2 / 24 - 0.001)).toBe(true);
    expect(showsTimeOfDay(0.01)).toBe(true);
    expect(showsTimeOfDay(1)).toBe(false);
  });
});
