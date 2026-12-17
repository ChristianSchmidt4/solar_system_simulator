import { SECONDS_PER_DAY } from '../../engine/src/index.js';

export interface DistanceUnit {
  readonly divisor: number;
  readonly unit: string;
  readonly decimals: number;
}

/** Einheit für eine Entfernung in km: km, T km (Tausend km) oder Mio. km; T und Mio. mit zwei Nachkommastellen. */
export function distanceUnit(km: number): DistanceUnit {
  if (km >= 1e6) return { divisor: 1e6, unit: 'Mio. km', decimals: 2 };
  if (km >= 1e3) return { divisor: 1e3, unit: 'T km', decimals: 2 };
  return { divisor: 1, unit: 'km', decimals: 0 };
}

/** Entfernung adaptiv in km, T km oder Mio. km. */
export function formatDistance(km: number): string {
  const { divisor, unit, decimals } = distanceUnit(km);
  return `${formatNumber(km / divisor, decimals)} ${unit}`;
}

function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Wie {@link formatDistance}, aber mit Vorzeichen für Koordinaten. */
export function formatSignedDistance(km: number): string {
  return `${km < 0 ? '-' : ''}${formatDistance(Math.abs(km))}`;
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
  return `${kmPerSecond.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km/s`;
}
