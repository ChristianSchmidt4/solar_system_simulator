import { SECONDS_PER_DAY, epochToUtc } from '../../engine/src/index.js';
import type { Epoch } from '../../engine/src/index.js';

export function secondsFromDays(days: number): number {
  return days * SECONDS_PER_DAY;
}

/** Zeitraffer in Simulationstagen pro Sekunde; der Slider ist exponentiell (Exponent -2..3 → 0,01..1000). */
export function sliderToSpeed(exponent: number): number {
  return Math.pow(10, exponent);
}

/** Zeitraffer als lesbare Einheit: Tage ab 1 Tag/s, darunter Stunden bzw. Minuten pro Sekunde. */
export function formatTimeScale(daysPerSecond: number): string {
  if (daysPerSecond >= 1) {
    return `${Math.round(daysPerSecond).toLocaleString('de-DE')} Tage/s`;
  }
  if (daysPerSecond * 24 >= 1) {
    return `${(daysPerSecond * 24).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std/s`;
  }
  return `${(daysPerSecond * 1440).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Min/s`;
}

export function formatSimDate(epoch: Epoch): string {
  return epochToUtc(epoch).toLocaleDateString('de-DE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
