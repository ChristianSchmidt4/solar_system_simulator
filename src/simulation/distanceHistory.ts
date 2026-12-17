export interface DistanceSample {
  readonly timeMs: number;
  readonly distanceKm: number;
}

/** Verlauf der Entfernung zum Beobachter seit der letzten Fokuswahl, ohne Zeitbegrenzung. */
/** Index des Werts, dessen Zeitpunkt `timeMs` am nächsten liegt; `-1` bei leerem Verlauf. */
export function nearestSampleIndex(samples: readonly DistanceSample[], timeMs: number): number {
  if (samples.length === 0) return -1;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.timeMs < timeMs) lo = mid + 1;
    else hi = mid;
  }
  const before = lo > 0 ? samples[lo - 1]! : undefined;
  if (before && timeMs - before.timeMs < samples[lo]!.timeMs - timeMs) return lo - 1;
  return lo;
}

export class DistanceHistory {
  private readonly samples: DistanceSample[] = [];

  get count(): number {
    return this.samples.length;
  }

  /** Nimmt einen Wert auf, außer der Zeitpunkt ist identisch mit dem letzten (z. B. bei Pause). */
  record(timeMs: number, distanceKm: number): boolean {
    const last = this.samples[this.samples.length - 1];
    if (last && last.timeMs === timeMs) return false;
    this.samples.push({ timeMs, distanceKm });
    return true;
  }

  clear(): void {
    this.samples.length = 0;
  }

  toArray(): readonly DistanceSample[] {
    return this.samples;
  }
}
