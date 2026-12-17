/** Schreibgeschützte Sicht auf einen 3D-Vektor. Wird in der öffentlichen API verwendet. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Veränderbarer 3D-Vektor mit statischen Operationen.
 *
 * Alle Operationen akzeptieren optional einen Zielvektor `out`, damit in
 * Schleifen keine neuen Objekte entstehen. `out` darf mit einem Eingabevektor
 * identisch sein.
 */
export class Vector3 implements Vec3 {
  x: number;
  y: number;
  z: number;

  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  static from(v: Vec3, out: Vector3 = new Vector3()): Vector3 {
    out.x = v.x;
    out.y = v.y;
    out.z = v.z;
    return out;
  }

  static add(a: Vec3, b: Vec3, out: Vector3 = new Vector3()): Vector3 {
    out.x = a.x + b.x;
    out.y = a.y + b.y;
    out.z = a.z + b.z;
    return out;
  }

  static subtract(a: Vec3, b: Vec3, out: Vector3 = new Vector3()): Vector3 {
    out.x = a.x - b.x;
    out.y = a.y - b.y;
    out.z = a.z - b.z;
    return out;
  }

  static scale(a: Vec3, factor: number, out: Vector3 = new Vector3()): Vector3 {
    out.x = a.x * factor;
    out.y = a.y * factor;
    out.z = a.z * factor;
    return out;
  }

  /** Teilt durch einen Skalar. Ein Divisor von 0 oder ein nicht endlicher Divisor ist ein Fehler. */
  static divide(a: Vec3, divisor: number, out: Vector3 = new Vector3()): Vector3 {
    if (divisor === 0 || !Number.isFinite(divisor)) {
      throw new RangeError(`Division durch ungültigen Divisor: ${divisor}`);
    }
    out.x = a.x / divisor;
    out.y = a.y / divisor;
    out.z = a.z / divisor;
    return out;
  }

  static lengthSquared(a: Vec3): number {
    return a.x * a.x + a.y * a.y + a.z * a.z;
  }

  /** Euklidischer Betrag. `Math.hypot` vermeidet Überlauf/Unterlauf bei extremen Werten. */
  static length(a: Vec3): number {
    return Math.hypot(a.x, a.y, a.z);
  }

  /** Normalisiert auf Länge 1. Der Nullvektor kann nicht normalisiert werden und löst einen Fehler aus. */
  static normalize(a: Vec3, out: Vector3 = new Vector3()): Vector3 {
    const len = Vector3.length(a);
    if (!(len > 0) || !Number.isFinite(len)) {
      throw new RangeError('Vektor mit Länge 0 oder nicht endlicher Länge kann nicht normalisiert werden.');
    }
    out.x = a.x / len;
    out.y = a.y / len;
    out.z = a.z / len;
    return out;
  }

  static dot(a: Vec3, b: Vec3): number {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  static cross(a: Vec3, b: Vec3, out: Vector3 = new Vector3()): Vector3 {
    const x = a.y * b.z - a.z * b.y;
    const y = a.z * b.x - a.x * b.z;
    const z = a.x * b.y - a.y * b.x;
    out.x = x;
    out.y = y;
    out.z = z;
    return out;
  }

  static distanceSquared(a: Vec3, b: Vec3): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return dx * dx + dy * dy + dz * dz;
  }

  static distance(a: Vec3, b: Vec3): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  static isFinite(a: Vec3): boolean {
    return Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z);
  }

  clone(): Vector3 {
    return new Vector3(this.x, this.y, this.z);
  }
}

/** Erzeugt einen eingefrorenen Vektor, der gefahrlos an Aufrufer weitergegeben werden kann. */
export function frozenVec3(x: number, y: number, z: number): Vec3 {
  return Object.freeze({ x, y, z });
}
