/** Deckkraft eines frisch aufgenommenen Spurpunkts. */
export const TRAIL_MAX_ALPHA = 0.35;

/** Alter in Umlaufzeiten, ab dem ein Punkt unsichtbar ist. */
export const TRAIL_LIFETIME_PERIODS = 1;

/** Deckkraft eines Spurpunkts linear über sein Alter (Simulationssekunden) bis zur Lebensdauer. */
export function trailAlpha(ageSeconds: number, periodSeconds: number): number {
  const age = Math.max(0, ageSeconds / periodSeconds);
  if (age >= TRAIL_LIFETIME_PERIODS) return 0;
  return TRAIL_MAX_ALPHA * (1 - age / TRAIL_LIFETIME_PERIODS);
}

/** Ringpuffer für die Bahnspur eines Körpers (Punkte im lokalen Koordinatensystem des Eltern-Körpers). */
export class Trail {
  /** Flache Koordinaten (x0,y0,z0,x1,…) in Aufnahmereihenfolge ab `start`. */
  private readonly data: Float32Array;
  private readonly times: Float64Array;
  private head = 0;
  private size = 0;
  private lastTime = Number.NEGATIVE_INFINITY;

  constructor(
    readonly capacity: number,
    readonly intervalSeconds: number,
  ) {
    if (!Number.isInteger(capacity) || capacity < 2) throw new RangeError('capacity muss eine ganze Zahl ≥ 2 sein.');
    if (!(intervalSeconds > 0)) throw new RangeError('intervalSeconds muss > 0 sein.');
    this.data = new Float32Array(3 * capacity);
    this.times = new Float64Array(capacity);
  }

  get count(): number {
    return this.size;
  }

  /** Nimmt den Punkt auf, wenn seit der letzten Aufnahme mindestens `intervalSeconds` vergangen sind. */
  record(timeSeconds: number, x: number, y: number, z: number): boolean {
    if (timeSeconds - this.lastTime < this.intervalSeconds) return false;
    this.lastTime = timeSeconds;
    const k = 3 * this.head;
    this.times[this.head] = timeSeconds;
    this.data[k] = x;
    this.data[k + 1] = y;
    this.data[k + 2] = z;
    this.head = (this.head + 1) % this.capacity;
    this.size = Math.min(this.size + 1, this.capacity);
    return true;
  }

  clear(): void {
    this.head = 0;
    this.size = 0;
    this.lastTime = Number.NEGATIVE_INFINITY;
  }

  /** Kopiert die Punkte (ältester zuerst) nach `out` und gibt ihre Anzahl zurück. */
  copyTo(out: Float32Array): number {
    const first = (this.head - this.size + this.capacity) % this.capacity;
    for (let i = 0; i < this.size; i++) {
      const src = 3 * ((first + i) % this.capacity);
      out[3 * i] = this.data[src]!;
      out[3 * i + 1] = this.data[src + 1]!;
      out[3 * i + 2] = this.data[src + 2]!;
    }
    return this.size;
  }

  /** Kopiert die Aufnahmezeiten (ältester zuerst) nach `out` und gibt ihre Anzahl zurück. */
  copyTimesTo(out: Float64Array): number {
    const first = (this.head - this.size + this.capacity) % this.capacity;
    for (let i = 0; i < this.size; i++) out[i] = this.times[(first + i) % this.capacity]!;
    return this.size;
  }
}
