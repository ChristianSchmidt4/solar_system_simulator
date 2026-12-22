import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { differenceSeconds, epochFromTdbSeconds, epochFromUtc } from '../engine/src/index.js';
import {
  DATE_INPUT_MIN,
  MONTH_FIRST,
  MONTH_LAST,
  dateInputValue,
  isAfterMonthRange,
  isMonthAvailable,
  isMonthInRange,
  monthKeyOf,
  monthName,
  monthStartEpoch,
  monthUrl,
  monthsInRange,
  parseTargetDate,
  startMonthFor,
  timeInputValue,
} from '../src/simulation/monthlyData';
import { SimulationRunner } from '../src/simulation/runner';
import { parseSnapshot } from '../src/simulation/snapshot';

function readMonth(name: string) {
  return parseSnapshot(JSON.parse(readFileSync(new URL(`../public/data/months/${name}.json`, import.meta.url), 'utf8')));
}

describe('Monatsschlüssel', () => {
  it('ignoriert den Tag und nutzt UTC', () => {
    expect(monthKeyOf(new Date('1985-03-17T23:59:00Z'))).toEqual({ year: 1985, month: 3 });
    expect(monthName({ year: 1985, month: 3 })).toBe('1985-03');
  });

  it('kennt den Bereich Februar 1972 bis Januar 2050', () => {
    expect(isMonthInRange({ year: 1972, month: 1 })).toBe(false);
    expect(isMonthInRange(MONTH_FIRST)).toBe(true);
    expect(isMonthInRange(MONTH_LAST)).toBe(true);
    expect(isMonthInRange({ year: 2050, month: 2 })).toBe(false);
    expect(isMonthAvailable({ year: 2050, month: 1 })).toBe(true);
    expect(isMonthAvailable({ year: 2000, month: 1 })).toBe(true);
    expect(monthsInRange()).toHaveLength(936);
    expect(DATE_INPUT_MIN).toBe('1972-02-01');
  });

  it('wählt die Startdatei: der Monat des Ziels, nach 2050 die letzte Datei, davor keine', () => {
    expect(startMonthFor(new Date('1985-03-17T12:00:00Z'))).toEqual({ year: 1985, month: 3 });
    expect(startMonthFor(new Date('1972-02-01T00:00:00Z'))).toEqual(MONTH_FIRST);
    expect(startMonthFor(new Date('2050-01-31T23:59:00Z'))).toEqual(MONTH_LAST);
    expect(startMonthFor(new Date('2051-01-01T00:00:00Z'))).toEqual(MONTH_LAST);
    expect(startMonthFor(new Date('2300-06-01T00:00:00Z'))).toEqual(MONTH_LAST);
    expect(startMonthFor(new Date('1972-01-31T23:59:00Z'))).toBeNull();
    expect(startMonthFor(new Date('1950-01-01T00:00:00Z'))).toBeNull();
  });

  it('erkennt Ziele nach dem letzten Monat mit Horizons-Daten', () => {
    expect(isAfterMonthRange(new Date('2050-01-31T12:00:00Z'))).toBe(false);
    expect(isAfterMonthRange(new Date('2050-02-01T00:00:00Z'))).toBe(true);
  });

  it('bildet die Adresse relativ zum Basispfad', () => {
    expect(monthUrl('/', { year: 1999, month: 12 })).toBe('/data/months/1999-12.json');
    expect(monthUrl('/solar_system_simulator/', MONTH_FIRST)).toBe('/solar_system_simulator/data/months/1972-02.json');
  });
});

describe('Datums- und Uhrzeitfeld', () => {
  it('formatiert die Epoche als UTC-Datum und -Uhrzeit', () => {
    const epoch = epochFromUtc(new Date('1999-12-31T23:59:30Z'));
    expect(dateInputValue(epoch)).toBe('1999-12-31');
    expect(timeInputValue(epoch)).toBe('23:59');
    const midnight = epochFromUtc(new Date('2000-01-01T00:00:00Z'));
    expect(dateInputValue(midnight)).toBe('2000-01-01');
    expect(timeInputValue(midnight)).toBe('00:00');
  });

  it('liest Datum und optionale Uhrzeit als UTC', () => {
    expect(parseTargetDate('1985-03-17')?.toISOString()).toBe('1985-03-17T00:00:00.000Z');
    expect(parseTargetDate('1985-03-17', '')?.toISOString()).toBe('1985-03-17T00:00:00.000Z');
    expect(parseTargetDate('1985-03-17', '14:30')?.toISOString()).toBe('1985-03-17T14:30:00.000Z');
    expect(parseTargetDate('1985-03-17', '14:30:15')?.toISOString()).toBe('1985-03-17T14:30:00.000Z');
  });

  it('verwirft ungültige Eingaben', () => {
    expect(parseTargetDate('')).toBeNull();
    expect(parseTargetDate('17.03.1985')).toBeNull();
    expect(parseTargetDate('1985-02-30')).toBeNull();
    expect(parseTargetDate('1985-03-17', '24:00')).toBeNull();
    expect(parseTargetDate('1985-03-17', 'x')).toBeNull();
  });

  it('übersteht den Kreislauf Feld → Epoche → Feld', () => {
    const date = parseTargetDate('2049-12-31', '07:05')!;
    const epoch = epochFromUtc(date);
    expect(dateInputValue(epoch)).toBe('2049-12-31');
    expect(timeInputValue(epoch)).toBe('07:05');
  });
});

describe('Monatsdateien', () => {
  const snapshotIds = parseSnapshot(
    JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf8')),
  ).states.map((s) => s.bodyId);

  it('liegen für jeden verfügbaren Monat vor, mit allen Körpern zum Monatsersten 00:00 UTC', () => {
    for (const key of monthsInRange()) {
      if (!isMonthAvailable(key)) continue;
      const month = readMonth(monthName(key));
      expect(month.states.map((s) => s.bodyId)).toEqual(snapshotIds);
      expect(Math.abs(differenceSeconds(month.epoch, monthStartEpoch(key)))).toBeLessThan(1e-3);
    }
  });

  it('passen zum J2000-Snapshot (01.01.2000 00:00 UTC, zwölf Stunden früher)', () => {
    const jan = readMonth('2000-01');
    expect(differenceSeconds(epochFromTdbSeconds(0), jan.epoch)).toBeCloseTo(43135.816, 2);
  });
});

describe('Vorrechnen ab dem Monatsersten', () => {
  it('endet genau auf dem Ziel, auch verteilt auf mehrere Aufrufe', () => {
    const start = readMonth('1985-03');
    const runner = new SimulationRunner();
    runner.initializeFromStates(start.epoch, start.states);
    const target = epochFromUtc(new Date('1985-03-02T06:30:00Z'));
    let calls = 0;
    while (runner.advanceTo(target, 100) > 0) calls++;
    expect(calls).toBeGreaterThan(1);
    expect(differenceSeconds(runner.epoch, target)).toBeCloseTo(0, 3);
    expect(runner.advanceTo(epochFromUtc(new Date('1985-03-01T00:00:00Z')))).toBe(0);
  });

  it('rechnet über die letzte Datei hinaus bis zum Ziel', () => {
    const last = readMonth('2050-01');
    const runner = new SimulationRunner();
    runner.initializeFromStates(last.epoch, last.states);
    const target = epochFromUtc(new Date('2051-01-01T00:00:00Z'));
    while (runner.advanceTo(target, 10_000) > 0);
    expect(Math.abs(differenceSeconds(runner.epoch, target))).toBeLessThan(1e-3);
  });

  it('trifft nach einem Monat die Horizons-Zustände des Folgemonats', () => {
    const start = readMonth('1985-03');
    const next = readMonth('1985-04');
    const runner = new SimulationRunner();
    runner.initializeFromStates(start.epoch, start.states);
    while (runner.advanceTo(next.epoch, 10_000) > 0);
    const errorKm = (id: string): number => {
      const sim = runner.getBodyState(id).position;
      const ref = next.states.find((s) => s.bodyId === id)!.position;
      return Math.hypot(sim.x - ref.x, sim.y - ref.y, sim.z - ref.z);
    };
    // Gemessen (engine/README.md): Erde 0,7 km, Mond 1,7 km, Merkur 14 km nach 31 Tagen.
    for (const id of ['199', '299', '399', '499', '599', '699']) expect(errorKm(id)).toBeLessThan(100);
    expect(errorKm('301')).toBeLessThan(500);
  });
});
