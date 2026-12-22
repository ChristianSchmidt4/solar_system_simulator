/** Blickwinkel in Grad (vertikal). */
export const FOV_MIN_DEG = 0.1;
export const FOV_MAX_DEG = 75;

/** Der Schieberegler arbeitet auf dem Zehnerlogarithmus des Blickwinkels. */
export const FOV_SLIDER_MIN = Math.log10(FOV_MIN_DEG);
export const FOV_SLIDER_MAX = Math.log10(FOV_MAX_DEG);

/** Schieberposition (Zehnerlogarithmus) zu Blickwinkel in Grad, auf vier signifikante Stellen gerundet. */
export function fovFromSliderExponent(exponent: number): number {
  return Number((10 ** exponent).toPrecision(4));
}

/** Blickwinkel in Grad zu Schieberposition (Zehnerlogarithmus). */
export function sliderExponentFromFov(fovDeg: number): number {
  return Math.log10(fovDeg);
}

/** Anzeige: zwei Nachkommastellen unter 1°, sonst eine. */
export function formatFov(fovDeg: number): string {
  const digits = fovDeg < 1 ? 2 : 1;
  return `${fovDeg.toLocaleString('de-DE', { maximumFractionDigits: digits })}°`;
}
