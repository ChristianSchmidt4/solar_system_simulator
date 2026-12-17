/**
 * Tests mit echtem Netzwerkzugriff auf JPL Horizons.
 * Ausführen mit: npm run test:live  (setzt HORIZONS_LIVE=1)
 * Ohne diese Variable werden die Dateien in diesem Ordner nicht ausgeführt.
 *
 * Es werden keine festen Genauigkeitsgarantien geprüft. Die Schwellen sind großzügige Plausibilitätsgrenzen
 * für das jeweilige Szenario (kurze Dauer, kleine Zeitschritte), keine Aussage über die Engine im Allgemeinen.
 */
import { describe, expect, it } from 'vitest';
import { HorizonsClient } from '../../src/astronomy/HorizonsClient.js';
import { HorizonsNoEphemerisError } from '../../src/astronomy/HorizonsErrors.js';
import { Vector3 } from '../../src/math/Vector3.js';
import { SolarSystemSimulation } from '../../src/simulation/SolarSystemSimulation.js';
import { epochFromTdbSeconds } from '../../src/time/Epoch.js';

const J2000 = epochFromTdbSeconds(0);
const client = new HorizonsClient({ cache: true, maxConcurrency: 4 });

describe('Horizons live: Client', () => {
  it('lädt den Zustand der Erde bei J2000 und stimmt mit der aufgezeichneten Antwort überein', async () => {
    const s = await client.getStateVector('399', J2000);
    expect(s.position.x).toBeCloseTo(-2.756674048281145e7, 0);
    expect(s.velocity.y).toBeCloseTo(-5.482119695478543, 8);
  });

  it('lädt das gesamte Sonnensystem mit gemeinsamem Zeitpunkt', async () => {
    const set = await client.getSolarSystemState(J2000);
    expect(set.states.size).toBe(47);
    for (const s of set.states.values()) expect(s.returnedJulianDateTdb).toBe(2451545);
  });

  it('UTC-Eingabe wird korrekt nach TDB umgerechnet (Gegenprobe mit Horizons TIME_TYPE=UT)', async () => {
    const utc = new Date('2020-06-15T00:00:00Z');
    const mine = await client.getStateVector('399', utc);

    const params = new URLSearchParams({
      format: 'json', COMMAND: "'399'", OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', CENTER: "'500@0'",
      REF_PLANE: 'ECLIPTIC', REF_SYSTEM: 'ICRF', OUT_UNITS: 'KM-S', VEC_TABLE: '2', VEC_CORR: 'NONE', CSV_FORMAT: 'YES',
      TIME_TYPE: 'UT', TLIST_TYPE: 'JD', TLIST: "'2459015.5'",
    });
    const raw = (await (await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${params}`)).json()) as { result: string };
    const row = raw.result.split('$$SOE')[1]!.split('$$EOE')[0]!.trim().split(',').map((c) => c.trim());
    const horizons = { x: Number(row[2]), y: Number(row[3]), z: Number(row[4]) };

    // Horizons rechnet UT→TDB intern; der Abstand der Zustände zeigt Zeitfehler als Weg (Erde ≈ 30 km/s).
    const distance = Vector3.distance(mine.position, horizons);
    console.log(`UTC→TDB-Gegenprobe: Positionsabstand ${distance.toFixed(3)} km (≙ ${(distance / 29.8 * 1000).toFixed(2)} ms)`);
    expect(distance).toBeLessThan(0.1); // < 0,1 km ≙ 3 ms Zeitfehler
  });

  it('meldet fehlende Ephemeriden (Phobos im Jahr 1500)', async () => {
    await expect(client.getStateVector('401', epochFromTdbSeconds((2268923.5 - 2451545) * 86400))).rejects.toThrow(
      HorizonsNoEphemerisError,
    );
  });
});

describe('Horizons live: Simulation gegen Horizons', () => {
  it('Planeten + Mond über 10 Tage: Abweichungen sind klein gegenüber den Bahnradien', async () => {
    const sim = new SolarSystemSimulation({
      client,
      bodyIds: ['10', '199', '299', '399', '301', '499', '599', '699', '799', '899', '999'],
      integrator: 'velocity-verlet',
      timeStepSeconds: 300,
    });
    await sim.initialize(J2000);
    const target = epochFromTdbSeconds(10 * 86400);
    const result = await sim.compareWithHorizons(target);
    for (const b of result.bodies) {
      // Ausgabe für den Anwender (kein Pass/Fail-Kriterium der Genauigkeit)
      console.log(
        `${b.name.padEnd(8)} Δr = ${b.positionError.toExponential(3)} km, Δv = ${b.velocityError.toExponential(3)} km/s` +
          (b.relativeToParent ? `, relativ zu ${b.relativeToParent.parentId}: ${b.relativeToParent.positionError.toExponential(3)} km` : ''),
      );
      expect(b.positionError).toBeLessThan(1e5);
    }
    const earth = result.bodies.find((b) => b.bodyId === '399')!;
    expect(earth.relativePositionError!).toBeLessThan(1e-3);
    const drift = Vector3.length(sim.getConservedQuantities().centerOfMass);
    expect(Number.isFinite(drift)).toBe(true);
  });

  it('Vergleich Verlet gegen RK4 für denselben Zeitraum', async () => {
    const ids = ['10', '399', '301', '599'];
    const errors: Record<string, number> = {};
    for (const integrator of ['velocity-verlet', 'rk4'] as const) {
      const sim = new SolarSystemSimulation({ client, bodyIds: ids, integrator, timeStepSeconds: 600 });
      await sim.initialize(J2000);
      const result = await sim.compareWithHorizons(epochFromTdbSeconds(5 * 86400));
      errors[integrator] = result.summary.maxPositionError;
      console.log(`${integrator}: max. Positionsfehler ${result.summary.maxPositionError.toExponential(3)} km (${result.summary.maxPositionErrorBodyId})`);
    }
    expect(Object.values(errors).every(Number.isFinite)).toBe(true);
  });

  it('Rückwärtsrechnung bis vor J2000 ist möglich und vergleichbar', async () => {
    const sim = new SolarSystemSimulation({ client, bodyIds: ['10', '399', '301'], timeStepSeconds: 300 });
    await sim.initialize(J2000);
    const result = await sim.compareWithHorizons(epochFromTdbSeconds(-3 * 86400));
    expect(result.elapsedSeconds).toBeCloseTo(-3 * 86400, 6);
    expect(result.summary.maxPositionError).toBeLessThan(1e5);
  });
});
