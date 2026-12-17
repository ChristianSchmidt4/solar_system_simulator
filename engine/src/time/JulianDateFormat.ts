import { J2000_JULIAN_DATE, SECONDS_PER_DAY } from '../physics/PhysicalConstants.js';
import type { Epoch } from './Epoch.js';

const FRACTION_DIGITS = 12;
const FRACTION_UNITS = 10 ** FRACTION_DIGITS;

/**
 * Formatiert eine TDB-Epoche als Julianisches Datum mit 12 Nachkommastellen (≈ 86 ns).
 * Ganzzahl- und Bruchteil werden getrennt berechnet, weil ein einzelnes `number` bei
 * JD ≈ 2,45·10⁶ nur etwa 0,04 ms auflösen würde.
 */
export function formatJulianDateTdb(epoch: Epoch): string {
  const days = epoch.tdbSecondsSinceJ2000 / SECONDS_PER_DAY;
  const wholeDays = Math.floor(days);
  let units = Math.round((days - wholeDays) * FRACTION_UNITS);
  let jdWhole = J2000_JULIAN_DATE + wholeDays;
  if (units >= FRACTION_UNITS) {
    units -= FRACTION_UNITS;
    jdWhole += 1;
  }
  return `${jdWhole}.${String(units).padStart(FRACTION_DIGITS, '0')}`;
}
