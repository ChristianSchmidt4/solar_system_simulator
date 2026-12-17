/**
 * Physikalische und astronomische Konstanten.
 * Einheiten: km, s, kg. Quellen stehen jeweils im Kommentar.
 */

/**
 * Newtonsche Gravitationskonstante in km³ kg⁻¹ s⁻².
 * CODATA 2018: 6,674 30(15) × 10⁻¹¹ m³ kg⁻¹ s⁻² (1 m³ = 10⁻⁹ km³).
 * Wird nur benötigt, um Massen in kg und GM ineinander umzurechnen
 * (Erhaltungsgrößen, Körper ohne direkt veröffentlichten GM-Wert).
 * Die Dynamik selbst verwendet ausschließlich GM.
 */
export const GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2 = 6.6743e-20;

/** Sekunden pro Tag (SI-Tag, Julianisches Datum). */
export const SECONDS_PER_DAY = 86400;

/** Julianisches Datum der Epoche J2000.0 (2000-01-01 12:00:00 TT). */
export const J2000_JULIAN_DATE = 2451545.0;

/** Unix-Zeit (s) von 2000-01-01T12:00:00 UTC. */
export const J2000_UNIX_SECONDS_UTC = 946728000;

/** TT − TAI in Sekunden (exakt, IAU-Definition). */
export const TT_MINUS_TAI_SECONDS = 32.184;

/** Astronomische Einheit in km (IAU 2012, exakt). */
export const ASTRONOMICAL_UNIT_KM = 149597870.7;

/** Rechnet eine Masse in kg in einen Gravitationsparameter GM in km³/s² um. */
export function gmFromMassKg(massKg: number): number {
  return massKg * GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2;
}

/** Rechnet einen Gravitationsparameter GM in km³/s² in eine Masse in kg um. */
export function massKgFromGm(gm: number): number {
  return gm / GRAVITATIONAL_CONSTANT_KM3_PER_KG_S2;
}
