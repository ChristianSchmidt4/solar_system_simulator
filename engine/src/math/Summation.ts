/**
 * Kompensierte Summation nach Neumaier. Verringert Rundungsfehler beim Aufsummieren
 * von Größen sehr unterschiedlicher Größenordnung (z. B. Energiebeiträge von Sonne und Monden).
 */
export class CompensatedSum {
  private sum = 0;
  private compensation = 0;

  add(value: number): void {
    const t = this.sum + value;
    if (Math.abs(this.sum) >= Math.abs(value)) {
      this.compensation += this.sum - t + value;
    } else {
      this.compensation += value - t + this.sum;
    }
    this.sum = t;
  }

  get value(): number {
    return this.sum + this.compensation;
  }
}
