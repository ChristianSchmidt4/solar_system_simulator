import { SECONDS_PER_DAY } from '../../engine/src/index.js';

export interface ScaledUnit {
  readonly divisor: number;
  readonly label: string;
  readonly decimals: number;
}

const SUPERSCRIPT_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
const MAX_EXPONENT = 24;

/**
 * Gemeinsame Einheit für Werte bis zum Betrag `maxAbs`: Zehnerpotenz in 3er-Schritten, 10⁰ wird nicht angezeigt.
 * Ohne Zehnerpotenz gelten `unscaledDecimals`, mit Zehnerpotenz immer zwei Nachkommastellen.
 */
export function scaleUnit(maxAbs: number, base: string, unscaledDecimals: number): ScaledUnit {
  let exponent = 0;
  while (exponent < MAX_EXPONENT && maxAbs >= 10 ** (exponent + 3)) exponent += 3;
  if (exponent === 0) return { divisor: 1, label: base, decimals: unscaledDecimals };
  const power = String(exponent)
    .split('')
    .map((digit) => SUPERSCRIPT_DIGITS[Number(digit)])
    .join('');
  return { divisor: 10 ** exponent, label: `· 10${power} ${base}`, decimals: 2 };
}

/** Einheit für Entfernungen in km; ohne Zehnerpotenz ganze km. */
export function distanceUnit(maxAbsKm: number): ScaledUnit {
  return scaleUnit(maxAbsKm, 'km', 0);
}

export function formatInUnit(value: number, unit: ScaledUnit): string {
  return formatNumber(value / unit.divisor, unit.decimals);
}

function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Entfernung adaptiv mit Zehnerpotenz, z. B. `149,60 · 10⁶ km` oder `512 km`. */
export function formatDistance(km: number): string {
  const unit = distanceUnit(Math.abs(km));
  return `${formatInUnit(km, unit)} ${unit.label}`;
}

/** Drei Koordinaten in km mit gemeinsamer Einheit; die Werte stehen ohne Einheit in `x`, `y`, `z`. */
export function formatVectorKm(x: number, y: number, z: number): { unit: string; x: string; y: string; z: string } {
  const unit = distanceUnit(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)));
  return { unit: unit.label, x: formatInUnit(x, unit), y: formatInUnit(y, unit), z: formatInUnit(z, unit) };
}

function formatFixed(value: number): string {
  return value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const DAYS_PER_JULIAN_YEAR = 365.25;
const MAX_PERIOD_DAYS = 500;

/** Umlaufdauer in Tagen, ab mehr als 500 Tagen in Jahren (julianisches Jahr). */
export function formatPeriod(seconds: number): string {
  const days = seconds / SECONDS_PER_DAY;
  if (days > MAX_PERIOD_DAYS) {
    return `${formatFixed(days / DAYS_PER_JULIAN_YEAR)} Jahre`;
  }
  return `${days.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tage`;
}

/** Koordinate in km, ganzzahlig mit Tausenderpunkten (de-DE), ohne Einheit. */
export function formatKm(km: number): string {
  return Math.round(km).toLocaleString('de-DE');
}

/**
 * Liest eine km-Eingabe mit Komma oder Punkt als Dezimaltrennzeichen und optionalen Tausenderpunkten.
 * Liefert `null` für ungültige Eingaben.
 */
export function parseKm(text: string): number | null {
  const trimmed = text.trim().replace(/\s?km$/i, '');
  if (!/^[+-]?\d{1,3}(\.\d{3})*(,\d+)?$|^[+-]?\d+([.,]\d+)?$/.test(trimmed)) return null;
  const normalized = /^[+-]?\d{1,3}(\.\d{3})+/.test(trimmed)
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function formatSpeed(kmPerSecond: number): string {
  const unit = scaleUnit(Math.abs(kmPerSecond), 'km/s', 2);
  return `${formatInUnit(kmPerSecond, unit)} ${unit.label}`;
}
