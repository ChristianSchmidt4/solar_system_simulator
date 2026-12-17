import { frozenVec3 } from '../math/Vector3.js';

/**
 * Newtonsche Gravitation für N Körper (direkte Summation, O(N²)).
 *
 * Physikalisches Modell: Punktmassen unter rein Newtonscher Gravitation. Nicht berücksichtigt sind
 * relativistische Effekte (z. B. Merkur-Periheldrehung), Gezeiten, Abplattung/höhere Gravitations-
 * momente (J2 usw.), Strahlungsdruck, nicht katalogisierte Körper (Asteroiden, kleine Monde) und
 * Gezeitenreibung. Die Abweichung zu Horizons wächst dadurch mit der Simulationsdauer.
 *
 * Einheiten: Position km, GM km³/s², Beschleunigung km/s².
 * Zustände liegen als flache Float64Array vor (x0,y0,z0,x1,…), um Allokationen zu vermeiden.
 */

/** Tritt auf, wenn zwei Körper (nahezu) denselben Ort haben und die Gravitation nicht definiert ist. */
export class GravitySingularityError extends Error {
  constructor(
    readonly indexA: number,
    readonly indexB: number,
    readonly distanceKm: number,
  ) {
    super(`Singularität: Körper ${indexA} und ${indexB} haben den Abstand ${distanceKm} km.`);
    this.name = 'GravitySingularityError';
  }
}

export interface GravityOptions {
  /**
   * Abstände² unterhalb dieser Schwelle (km²) lösen einen {@link GravitySingularityError} aus.
   * Es erfolgt keine stille Abschwächung der Kraft (kein Softening). Standard: 1e-12 km² (1 mm).
   */
  readonly minDistanceSquared?: number;
}

const DEFAULT_MIN_DISTANCE_SQUARED = 1e-12;

/**
 * Berechnet die Beschleunigungen aller Körper aus `a_i = Σ_{j≠i} GM_j (r_j − r_i) / |r_j − r_i|³`.
 *
 * Nutzt die Symmetrie der Paarwechselwirkung: pro Paar wird nur ein Abstand und eine Potenz
 * ausgewertet, `a_i += GM_j·d/r³`, `a_j −= GM_i·d/r³`.
 *
 * @param positions  Positionen in km, Länge 3·n
 * @param gm         Gravitationsparameter in km³/s², Länge n
 * @param out        Zielarray für die Beschleunigungen in km/s², Länge 3·n (wird überschrieben)
 */
export function computeAccelerations(
  positions: Float64Array,
  gm: Float64Array,
  out: Float64Array,
  options: GravityOptions = {},
): void {
  const n = gm.length;
  if (positions.length !== 3 * n || out.length !== 3 * n) {
    throw new RangeError('Array-Längen passen nicht zusammen (erwartet: positions und out je 3·n, gm n).');
  }
  const minD2 = options.minDistanceSquared ?? DEFAULT_MIN_DISTANCE_SQUARED;
  out.fill(0);

  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const xi = positions[i3]!;
    const yi = positions[i3 + 1]!;
    const zi = positions[i3 + 2]!;
    const gmi = gm[i]!;
    let axi = out[i3]!;
    let ayi = out[i3 + 1]!;
    let azi = out[i3 + 2]!;

    for (let j = i + 1; j < n; j++) {
      const j3 = j * 3;
      const dx = positions[j3]! - xi;
      const dy = positions[j3 + 1]! - yi;
      const dz = positions[j3 + 2]! - zi;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (!(d2 >= minD2) || !Number.isFinite(d2)) {
        throw new GravitySingularityError(i, j, Math.sqrt(d2));
      }
      const invD = 1 / Math.sqrt(d2);
      const invD3 = invD * invD * invD;
      const gmj = gm[j]!;

      const fi = gmj * invD3;
      axi += dx * fi;
      ayi += dy * fi;
      azi += dz * fi;

      const fj = gmi * invD3;
      out[j3] = out[j3]! - dx * fj;
      out[j3 + 1] = out[j3 + 1]! - dy * fj;
      out[j3 + 2] = out[j3 + 2]! - dz * fj;
    }
    out[i3] = axi;
    out[i3 + 1] = ayi;
    out[i3 + 2] = azi;
  }
}

/**
 * Beschleunigung eines einzelnen Punkts durch eine Menge von Quellen (für Tests und Einzelabfragen).
 * Quellen am selben Ort wie der Punkt lösen einen {@link GravitySingularityError} aus.
 */
export function accelerationAt(
  point: { readonly x: number; readonly y: number; readonly z: number },
  sourcePositions: Float64Array,
  sourceGm: Float64Array,
  options: GravityOptions = {},
): { readonly x: number; readonly y: number; readonly z: number } {
  const minD2 = options.minDistanceSquared ?? DEFAULT_MIN_DISTANCE_SQUARED;
  let ax = 0;
  let ay = 0;
  let az = 0;
  for (let j = 0; j < sourceGm.length; j++) {
    const dx = sourcePositions[3 * j]! - point.x;
    const dy = sourcePositions[3 * j + 1]! - point.y;
    const dz = sourcePositions[3 * j + 2]! - point.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (!(d2 >= minD2) || !Number.isFinite(d2)) throw new GravitySingularityError(-1, j, Math.sqrt(d2));
    const f = sourceGm[j]! / (d2 * Math.sqrt(d2));
    ax += dx * f;
    ay += dy * f;
    az += dz * f;
  }
  return frozenVec3(ax, ay, az);
}
