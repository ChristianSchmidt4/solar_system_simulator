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

const SUPERSCRIPT_TO_ASCII: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+',
};
const UNIT_EXPONENTS: Record<string, number> = { t: 3, tsd: 3, mio: 6, mrd: 9 };

/**
 * Liest eine km-Eingabe. Erlaubt sind Komma oder Punkt als Dezimaltrennzeichen, Tausendertrennzeichen
 * (Punkt oder Leerzeichen), Einheiten `km`, `T km`, `Mio. km`, `Mrd. km` sowie Zehnerpotenzen
 * wie `· 10⁶ km`, `x 10^6`, `E6` oder `e-3`. Liefert `null` für ungültige Eingaben.
 */
export function parseKm(text: string): number | null {
  let s = text
    .trim()
    .replace(/\u00a0/g, ' ')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (match) => `^${[...match].map((c) => SUPERSCRIPT_TO_ASCII[c]).join('')}`);
  let unitExponent = 0;
  const unitMatch = /\s*(Tsd|T|Mio|Mrd)\.?\s*km$/i.exec(s);
  if (unitMatch) {
    unitExponent = UNIT_EXPONENTS[unitMatch[1].toLowerCase()];
    s = s.slice(0, unitMatch.index);
  } else {
    s = s.replace(/\s*km$/i, '');
  }
  let powerExponent = 0;
  const powerMatch = /(?:\s*[·*×x]?\s*10\s*\^\s*([+-]?\d+)|\s*[eE]([+-]?\d+))$/.exec(s);
  if (powerMatch) {
    powerExponent = Number(powerMatch[1] ?? powerMatch[2]);
    s = s.slice(0, powerMatch.index);
  }
  s = s.trim();
  let mantissa: string;
  if (powerMatch) {
    if (s === '') mantissa = '1';
    else if (/^[+-]?\d+([.,]\d+)?$/.test(s)) mantissa = s.replace(',', '.');
    else if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) mantissa = s.replace(/\./g, '').replace(',', '.');
    else return null;
  } else if (/^[+-]?\d{1,3}([. ]\d{3})+(,\d+)?$/.test(s)) {
    mantissa = s.replace(/[. ]/g, '').replace(',', '.');
  } else if (/^[+-]?\d+([.,]\d+)?$/.test(s)) {
    mantissa = s.replace(',', '.');
  } else {
    return null;
  }
  const value = Number(`${mantissa}e${powerExponent + unitExponent}`);
  return Number.isFinite(value) ? value : null;
}

/** Winkel in Grad mit zwei Nachkommastellen, Eingabe in Radiant. */
export function formatDegrees(radians: number): string {
  return `${formatFixed((radians * 180) / Math.PI)}°`;
}

export function formatSpeed(kmPerSecond: number): string {
  const unit = scaleUnit(Math.abs(kmPerSecond), 'km/s', 2);
  return `${formatInUnit(kmPerSecond, unit)} ${unit.label}`;
}
