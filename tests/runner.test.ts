import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_STEPS_PER_ADVANCE, SimulationRunner } from '../src/simulation/runner';
import { parseSnapshot } from '../src/simulation/snapshot';

const initial = parseSnapshot(JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf8')));
const DAY = 86400;

function createRunner(): SimulationRunner {
  const runner = new SimulationRunner();
  runner.initializeFromStates(initial.epoch, initial.states);
  return runner;
}

describe('SimulationRunner', () => {
  it('wählt den Zeitschritt kleiner als 1/100 der kürzesten Umlaufdauer', () => {
    const runner = createRunner();
    const shortest = Math.min(...runner.orbitPeriods().values());
    expect(runner.timeStepSeconds).toBeLessThanOrEqual(shortest / 100 + 1e-9);
  });

  it('liefert Umlaufdauern für alle Körper mit Eltern-Körper', () => {
    const periods = createRunner().orbitPeriods();
    expect(periods.size).toBe(47);
    expect(periods.get('399')! / DAY).toBeGreaterThan(360);
    expect(periods.get('399')! / DAY).toBeLessThan(370);
    expect(periods.get('301')! / DAY).toBeGreaterThan(26);
    expect(periods.get('301')! / DAY).toBeLessThan(29);
  });

  it('liefert Bahnexzentrizitäten, die zu den Planeten passen', () => {
    const eccentricities = createRunner().orbitEccentricities();
    expect(eccentricities.get('399')!).toBeGreaterThan(0.01);
    expect(eccentricities.get('399')!).toBeLessThan(0.02);
    expect(eccentricities.get('499')!).toBeGreaterThan(0.08);
    expect(eccentricities.get('499')!).toBeLessThan(0.1);
    expect(eccentricities.get('301')!).toBeGreaterThan(0.04);
    expect(eccentricities.get('301')!).toBeLessThan(0.07);
  });

  it('liefert Bahnneigungen gegen die Ekliptik für Planeten und den Erdmond', () => {
    const inclinations = createRunner().orbitInclinations();
    const deg = (id: string) => (inclinations.get(id)! * 180) / Math.PI;
    expect(deg('199')).toBeGreaterThan(6.5);
    expect(deg('199')).toBeLessThan(7.5);
    expect(deg('499')).toBeGreaterThan(1.7);
    expect(deg('499')).toBeLessThan(2);
    expect(deg('301')).toBeGreaterThan(4.5);
    expect(deg('301')).toBeLessThan(5.5);
  });

  it('liefert Bahnneigungen von Monden gegen den Äquator des Mutterplaneten', () => {
    const inclinations = createRunner().orbitInclinations();
    const deg = (id: string) => (inclinations.get(id)! * 180) / Math.PI;
    expect(deg('801')).toBeGreaterThan(155);
    expect(deg('801')).toBeLessThan(158);
  });

  it('liefert Achsneigungen zur Ekliptik, bei rückläufiger Rotation über 90°', () => {
    const runner = createRunner();
    const deg = (id: string) => (runner.axialTiltRad(id)! * 180) / Math.PI;
    expect(deg('399')).toBeGreaterThan(23.4);
    expect(deg('399')).toBeLessThan(23.5);
    expect(deg('299')).toBeGreaterThan(170);
    expect(deg('799')).toBeGreaterThan(90);
    expect(runner.axialTiltRad('505')).toBeUndefined();
  });

  it('bewegt die Zeit um die simulierte Dauer weiter', () => {
    const runner = createRunner();
    const result = runner.advance(DAY, 0);
    expect(result.limited).toBe(false);
    expect(result.simulatedSeconds).toBe(DAY);
    expect(runner.elapsedSeconds).toBeCloseTo(DAY, 3);
  });

  it('begrenzt den Aufwand pro Aufruf', () => {
    const runner = createRunner();
    const result = runner.advance(1000 * 365 * DAY, 0);
    expect(result.limited).toBe(true);
    expect(result.simulatedSeconds).toBeCloseTo(MAX_STEPS_PER_ADVANCE * runner.timeStepSeconds, 3);
  });

  it('meldet Zwischenstände an den Aufrufer', () => {
    const runner = createRunner();
    let samples = 0;
    runner.advance(DAY, 3600, () => samples++);
    expect(samples).toBeGreaterThan(1);
  });

  it('lässt die Erde nach etwa einem Jahr nahe an ihre Ausgangsposition zurückkehren', () => {
    const runner = createRunner();
    const start = runner.getBodyState('399').position;
    const year = 365.25636 * DAY;
    let done = 0;
    while (done < year) done += runner.advance(year - done, 0).simulatedSeconds;
    const end = runner.getBodyState('399').position;
    const offsetAu = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z) / 149597870.7;
    expect(offsetAu).toBeLessThan(0.02);
  });

  it('liefert Entfernung und Geschwindigkeit relativ zum Eltern-Körper', () => {
    const runner = createRunner();
    const earth = runner.getMotion('399', '10');
    expect(earth.distanceKm / 149597870.7).toBeGreaterThan(0.98);
    expect(earth.distanceKm / 149597870.7).toBeLessThan(1.02);
    expect(earth.speedKmPerSecond).toBeGreaterThan(29);
    expect(earth.speedKmPerSecond).toBeLessThan(31);

    const moon = runner.getMotion('301', '399');
    expect(moon.distanceKm).toBeGreaterThan(350000);
    expect(moon.distanceKm).toBeLessThan(410000);
    expect(moon.speedKmPerSecond).toBeGreaterThan(0.9);
    expect(moon.speedKmPerSecond).toBeLessThan(1.2);
  });

  it('liefert den Geschwindigkeitsvektor passend zum Betrag', () => {
    const runner = createRunner();
    const earth = runner.getMotion('399', '10');
    const v = earth.velocityKmPerSecond;
    expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(earth.speedKmPerSecond, 9);
  });

  it('misst die Sonne gegenüber dem Baryzentrum, wenn kein Eltern-Körper angegeben ist', () => {
    const sun = createRunner().getMotion('10');
    expect(sun.distanceKm).toBeLessThan(2.5 * 695700);
    expect(sun.speedKmPerSecond).toBeLessThan(0.05);
  });

  it('erkennt, ob ein Körper simuliert wird', () => {
    const runner = createRunner();
    expect(runner.hasBody('399')).toBe(true);
    expect(runner.hasBody('12345')).toBe(false);
  });

  it('simuliert nichts bei Dauer 0', () => {
    const runner = createRunner();
    expect(runner.advance(0, 0)).toEqual({ simulatedSeconds: 0, limited: false });
    expect(runner.elapsedSeconds).toBe(0);
  });
});
