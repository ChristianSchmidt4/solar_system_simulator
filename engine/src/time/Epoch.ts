import {
  J2000_JULIAN_DATE,
  J2000_UNIX_SECONDS_UTC,
  SECONDS_PER_DAY,
  TT_MINUS_TAI_SECONDS,
} from '../physics/PhysicalConstants.js';

/**
 * Zeitmodell
 * ==========
 * Es gibt drei streng getrennte Zeitbegriffe:
 *
 * 1. Ephemeridenzeit: {@link Epoch}, ein Zeitpunkt in TDB (Barycentric Dynamical Time),
 *    gemessen in SI-Sekunden seit J2000.0 (JD 2451545.0 TDB). Das ist die Zeitskala von
 *    JPL Horizons und der Bewegungsgleichungen des Sonnensystems.
 * 2. Simulationszeit: vergangene Sekunden seit dem Start der Simulation (`elapsedSeconds`),
 *    ausschließlich aus Integrationsschritten aufsummiert.
 * 3. Realzeit (Systemuhr): wird von der Engine nie gelesen.
 *
 * UTC-Eingaben (`Date`) werden einmalig in TDB umgerechnet.
 */

/** Zeitpunkt in TDB, Sekunden seit J2000.0. */
export interface Epoch {
  readonly tdbSecondsSinceJ2000: number;
}

/** Eingaben, die die API als Zeitpunkt akzeptiert: `Date` wird als UTC gelesen, `Epoch` ist TDB. */
export type TimeInput = Date | Epoch;

/**
 * TAI − UTC in Sekunden: [Beginn der Gültigkeit als Unix-Zeit in s (UTC), Wert].
 * Quelle: IERS Bulletin C / IANA leap-seconds.list. Letzte Schaltsekunde: 2016-12-31.
 */
const LEAP_SECONDS: ReadonlyArray<readonly [string, number]> = [
  ['1972-01-01', 10],
  ['1972-07-01', 11],
  ['1973-01-01', 12],
  ['1974-01-01', 13],
  ['1975-01-01', 14],
  ['1976-01-01', 15],
  ['1977-01-01', 16],
  ['1978-01-01', 17],
  ['1979-01-01', 18],
  ['1980-01-01', 19],
  ['1981-07-01', 20],
  ['1982-07-01', 21],
  ['1983-07-01', 22],
  ['1985-07-01', 23],
  ['1988-01-01', 24],
  ['1990-01-01', 25],
  ['1991-01-01', 26],
  ['1992-07-01', 27],
  ['1993-07-01', 28],
  ['1994-07-01', 29],
  ['1996-01-01', 30],
  ['1997-07-01', 31],
  ['1999-01-01', 32],
  ['2006-01-01', 33],
  ['2009-01-01', 34],
  ['2012-07-01', 35],
  ['2015-07-01', 36],
  ['2017-01-01', 37],
];

const LEAP_TABLE_MS: ReadonlyArray<readonly [number, number]> = LEAP_SECONDS.map(
  ([date, offset]) => [Date.parse(`${date}T00:00:00Z`), offset] as const,
);

/**
 * TAI − UTC in Sekunden für einen UTC-Zeitpunkt (Unix-Millisekunden).
 * Vor 1972 war UTC nicht über ganze Schaltsekunden definiert; dort wird ein Fehler ausgelöst
 * (stattdessen eine TDB-`Epoch` verwenden). Nach der letzten bekannten Schaltsekunde gilt der
 * letzte Wert weiter; künftige Schaltsekunden sind nicht vorhersagbar.
 */
export function taiMinusUtcSeconds(unixMs: number): number {
  const first = LEAP_TABLE_MS[0]!;
  if (unixMs < first[0]) {
    throw new RangeError('UTC-Zeitpunkte vor 1972-01-01 werden nicht unterstützt. Eine TDB-Epoch verwenden.');
  }
  let offset = first[1];
  for (const [start, value] of LEAP_TABLE_MS) {
    if (unixMs >= start) offset = value;
    else break;
  }
  return offset;
}

/**
 * TDB − TT in Sekunden (Fairhead-Bretagnon-Näherung, führender Term, Amplitude ≈ 1,7 ms).
 * Genauigkeit gegenüber der vollen Reihe: einige 10 µs. Das entspricht bei 30 km/s
 * (Erde) Positionsunterschieden im Bereich von Metern.
 */
export function tdbMinusTtSeconds(ttSecondsSinceJ2000: number): number {
  const daysSinceJ2000 = ttSecondsSinceJ2000 / SECONDS_PER_DAY;
  const g = ((357.53 + 0.98560028 * daysSinceJ2000) * Math.PI) / 180;
  return 0.001657 * Math.sin(g) + 0.000014 * Math.sin(2 * g);
}

function assertFiniteNumber(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} muss eine endliche Zahl sein, erhalten: ${value}`);
}

export function epochFromTdbSeconds(tdbSecondsSinceJ2000: number): Epoch {
  assertFiniteNumber(tdbSecondsSinceJ2000, 'tdbSecondsSinceJ2000');
  return Object.freeze({ tdbSecondsSinceJ2000 });
}

/** Epoche aus einem Julianischen Datum in TDB. */
export function epochFromJulianDateTdb(jdTdb: number): Epoch {
  assertFiniteNumber(jdTdb, 'jdTdb');
  return epochFromTdbSeconds((jdTdb - J2000_JULIAN_DATE) * SECONDS_PER_DAY);
}

/** Epoche aus einem UTC-Zeitpunkt (Auflösung: Millisekunden des `Date`-Objekts). */
export function epochFromUtc(date: Date): Epoch {
  const unixMs = date.getTime();
  assertFiniteNumber(unixMs, 'Date');
  const utcSecondsSinceJ2000 = unixMs / 1000 - J2000_UNIX_SECONDS_UTC;
  const ttSeconds = utcSecondsSinceJ2000 + taiMinusUtcSeconds(unixMs) + TT_MINUS_TAI_SECONDS;
  return epochFromTdbSeconds(ttSeconds + tdbMinusTtSeconds(ttSeconds));
}

export function toEpoch(input: TimeInput): Epoch {
  return input instanceof Date ? epochFromUtc(input) : epochFromTdbSeconds(input.tdbSecondsSinceJ2000);
}

export function epochToJulianDateTdb(epoch: Epoch): number {
  return J2000_JULIAN_DATE + epoch.tdbSecondsSinceJ2000 / SECONDS_PER_DAY;
}

/** Umkehrung von {@link epochFromUtc} (iterativ wegen der Schaltsekundentabelle). */
export function epochToUtc(epoch: Epoch): Date {
  const tdb = epoch.tdbSecondsSinceJ2000;
  const tt = tdb - tdbMinusTtSeconds(tdb);
  let unixMs = (tt - TT_MINUS_TAI_SECONDS + J2000_UNIX_SECONDS_UTC - 37) * 1000;
  for (let i = 0; i < 3; i++) {
    const utc = tt - TT_MINUS_TAI_SECONDS - taiMinusUtcSeconds(unixMs) + J2000_UNIX_SECONDS_UTC;
    unixMs = Math.round(utc * 1000);
  }
  return new Date(unixMs);
}

export function addSeconds(epoch: Epoch, seconds: number): Epoch {
  return epochFromTdbSeconds(epoch.tdbSecondsSinceJ2000 + seconds);
}

/** Differenz `a − b` in Sekunden. */
export function differenceSeconds(a: Epoch, b: Epoch): number {
  return a.tdbSecondsSinceJ2000 - b.tdbSecondsSinceJ2000;
}
