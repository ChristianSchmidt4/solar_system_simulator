import { epochFromUtc, epochToUtc } from '../../engine/src/index.js';
import type { Epoch } from '../../engine/src/index.js';

/**
 * Monatsdateien `public/data/months/jjjj-mm.json` mit den Horizons-Zuständen aller Körper am Monatsersten,
 * 00:00 UTC. Erzeugt von `npm run months` (scripts/fetch-months.mjs, gleicher Bereich).
 */
export interface MonthKey {
  readonly year: number;
  /** 1 bis 12 */
  readonly month: number;
}

export const MONTH_FIRST: MonthKey = { year: 1972, month: 2 };
export const MONTH_LAST: MonthKey = { year: 2050, month: 1 };

/** Monate im Bereich, die `npm run months` verworfen hat (fehlende Körper). Leer, solange alle vollständig sind. */
export const DROPPED_MONTHS: readonly string[] = [];

export const MONTHS_DIR = 'data/months/';

export function monthName(key: MonthKey): string {
  return `${key.year}-${String(key.month).padStart(2, '0')}`;
}

/** Monat (UTC) eines Datums; der Tag wird ignoriert. */
export function monthKeyOf(date: Date): MonthKey {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function monthIndex(key: MonthKey): number {
  return key.year * 12 + (key.month - 1);
}

export function isMonthInRange(key: MonthKey): boolean {
  const i = monthIndex(key);
  return i >= monthIndex(MONTH_FIRST) && i <= monthIndex(MONTH_LAST);
}

/** Monat hat eine Datei: im Bereich und nicht verworfen. */
export function isMonthAvailable(key: MonthKey): boolean {
  return isMonthInRange(key) && !DROPPED_MONTHS.includes(monthName(key));
}

/**
 * Monatsdatei, ab deren Monatsersten ein Ziel vorgerechnet wird. Ziele nach dem letzten Monat rechnen ab der
 * letzten Datei. `null`, wenn es keine Datei gibt: vor dem ersten Monat oder bei einem verworfenen Monat.
 */
export function startMonthFor(target: Date): MonthKey | null {
  const key = monthKeyOf(target);
  if (monthIndex(key) < monthIndex(MONTH_FIRST)) return null;
  const start = monthIndex(key) > monthIndex(MONTH_LAST) ? MONTH_LAST : key;
  return DROPPED_MONTHS.includes(monthName(start)) ? null : start;
}

/** Ziel liegt nach dem letzten Monat mit Horizons-Daten, die Genauigkeit des Vorrechnens sinkt dort. */
export function isAfterMonthRange(target: Date): boolean {
  return monthIndex(monthKeyOf(target)) > monthIndex(MONTH_LAST);
}

/** Alle Monate des Bereichs in aufsteigender Reihenfolge. */
export function monthsInRange(): MonthKey[] {
  const months: MonthKey[] = [];
  for (let i = monthIndex(MONTH_FIRST); i <= monthIndex(MONTH_LAST); i++) {
    months.push({ year: Math.floor(i / 12), month: (i % 12) + 1 });
  }
  return months;
}

/** Monatserster 00:00 UTC als TDB-Epoche, der Zeitpunkt der Monatsdatei. */
export function monthStartEpoch(key: MonthKey): Epoch {
  return epochFromUtc(new Date(Date.UTC(key.year, key.month - 1, 1)));
}

export function monthUrl(base: string, key: MonthKey): string {
  return `${base}${MONTHS_DIR}${monthName(key)}.json`;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** Wert für `<input type="date">` (jjjj-mm-tt, UTC). */
export function dateInputValue(epoch: Epoch): string {
  const d = epochToUtc(epoch);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Wert für `<input type="time">` (hh:mm, UTC). Sekunden werden abgeschnitten. */
export function timeInputValue(epoch: Epoch): string {
  const d = epochToUtc(epoch);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Frühestes wählbares Datum (`min` des Datumsfelds). Nach oben gibt es keine Grenze. */
export const DATE_INPUT_MIN = `${pad(MONTH_FIRST.year, 4)}-${pad(MONTH_FIRST.month)}-01`;

/**
 * Zielzeitpunkt (UTC) aus den Werten von Datums- und Uhrzeitfeld. Ohne Uhrzeit gilt 00:00.
 * `null` bei ungültiger Eingabe.
 */
export function parseTargetDate(dateValue: string, timeValue?: string): Date | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  if (!dm) return null;
  const [year, month, day] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  let hours = 0;
  let minutes = 0;
  if (timeValue !== undefined && timeValue !== '') {
    const tm = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(timeValue);
    if (!tm) return null;
    hours = Number(tm[1]);
    minutes = Number(tm[2]);
    if (hours > 23 || minutes > 59) return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day, hours, minutes));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}
