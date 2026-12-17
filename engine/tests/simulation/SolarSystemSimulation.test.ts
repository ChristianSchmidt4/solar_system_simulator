import { describe, expect, it } from 'vitest';
import { CelestialBodyCatalog, DEFAULT_CATALOG } from '../../src/astronomy/CelestialBodyCatalog.js';
import { HorizonsClient } from '../../src/astronomy/HorizonsClient.js';
import { HorizonsNoEphemerisError } from '../../src/astronomy/HorizonsErrors.js';
import { Vector3 } from '../../src/math/Vector3.js';
import { SolarSystemSimulation } from '../../src/simulation/SolarSystemSimulation.js';
import {
  MissingGmError,
  NotInitializedError,
  TimeStepError,
  UnknownBodyError,
} from '../../src/simulation/SimulationErrors.js';
import { massKgFromGm } from '../../src/physics/PhysicalConstants.js';
import { GravitySingularityError } from '../../src/physics/Gravity.js';
import { epochFromTdbSeconds } from '../../src/time/Epoch.js';
import { J2000_JD, fixtureFetch, fixtures, noSleep, queryOf, response } from '../helpers.js';
import type { FetchLike } from '../../src/astronomy/HorizonsClient.js';
import { makeTwoBodySimulation, twoBodyOrbit } from './testSystems.js';

const J2000 = epochFromTdbSeconds(0);

function offlineClient(fetchImpl: FetchLike = fixtureFetch()): HorizonsClient {
  return new HorizonsClient({ fetch: fetchImpl, sleep: noSleep, retryBaseDelayMs: 1, cache: true });
}

async function fullSystem(config: ConstructorParameters<typeof SolarSystemSimulation>[0] = {}): Promise<SolarSystemSimulation> {
  const sim = new SolarSystemSimulation({ client: offlineClient(), ...config });
  await sim.initialize(J2000);
  return sim;
}

describe('SolarSystemSimulation: Initialisierung (aufgezeichnete Horizons-Daten)', () => {
  it('lädt Sonne, Planeten, Pluto und Monde; Nereid wird als Testteilchen gekennzeichnet', async () => {
    const sim = await fullSystem();
    expect(sim.getBodyIds()).toHaveLength(48);
    const nereid = sim.getBodyState('802');
    expect(nereid.gm).toBe(0);
    expect(nereid.gmStatus).toBe('test-particle');
    expect(sim.getBodyState('399').gmStatus).toBe('known');
    expect(sim.getSimulationTime().epoch.tdbSecondsSinceJ2000).toBe(0);
    expect(sim.getSimulationTime().elapsedSeconds).toBe(0);
  });

  it('übernimmt die Horizons-Vektoren unverändert', async () => {
    const sim = await fullSystem();
    const earth = sim.getBodyState('399');
    expect(earth.position.x).toBeCloseTo(-2.756674048281145e7, 3);
    expect(earth.velocity.x).toBeCloseTo(-29.78494749851088, 12);
  });

  it('missingGm "error", "exclude" und "test-particle"', async () => {
    const strict = new SolarSystemSimulation({ client: offlineClient(), missingGm: 'error' });
    await expect(strict.initialize(J2000)).rejects.toThrow(MissingGmError);
    expect(strict.isInitialized).toBe(false);

    const excluding = await fullSystem({ missingGm: 'exclude' });
    expect(excluding.getBodyIds()).not.toContain('802');
    expect(excluding.getExcludedBodies()).toMatchObject([{ id: '802', reason: 'missing-gm' }]);
  });

  it('onMissingEphemeris: Fehler oder Ausschluss', async () => {
    const noPhobos: FetchLike = (url, init) =>
      queryOf(url).get('COMMAND') === "'401'"
        ? Promise.resolve(response({ body: JSON.stringify(fixtures.errors.noEphemeris) }))
        : fixtureFetch()(url, init);
    const failing = new SolarSystemSimulation({ client: offlineClient(noPhobos) });
    await expect(failing.initialize(J2000)).rejects.toThrow(HorizonsNoEphemerisError);

    const tolerant = new SolarSystemSimulation({ client: offlineClient(noPhobos), onMissingEphemeris: 'exclude' });
    await tolerant.initialize(J2000);
    expect(tolerant.getBodyIds()).not.toContain('401');
    expect(tolerant.getExcludedBodies().find((b) => b.id === '401')?.reason).toBe('missing-ephemeris');
  });

  it('lässt den bisherigen Zustand bei einem Initialisierungsfehler unverändert', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    sim.simulate(3600, 600);
    const before = sim.getState();
    const broken = new SolarSystemSimulation({
      client: offlineClient(() => Promise.resolve(response({ status: 400, body: 'x' }))),
      bodyIds: ['10', '399'],
    });
    await expect(broken.initialize(J2000)).rejects.toThrow();
    expect(sim.getState()).toEqual(before);
  });

  it('bodyIds beschränkt die Simulation und der Katalog ist dynamisch', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'] });
    expect(sim.getBodyIds()).toEqual(['10', '399', '301']);
    const custom = new CelestialBodyCatalog(DEFAULT_CATALOG.definitions().filter((d) => ['10', '399'].includes(d.id)));
    const sim2 = await fullSystem({ catalog: custom });
    expect(sim2.getBodyIds()).toEqual(['10', '399']);
    expect(() => new SolarSystemSimulation({ bodyIds: ['424242'] })).toThrow(RangeError);
  });

  it('initializeFromStates funktioniert ohne Netzwerk', () => {
    const sim = makeTwoBodySimulation(twoBodyOrbit(10000, 0));
    expect(sim.isInitialized).toBe(true);
    expect(sim.getBodyIds()).toEqual(['1', '2']);
  });
});

describe('SolarSystemSimulation: Verwendung vor Initialisierung', () => {
  it('wirft NotInitializedError', () => {
    const sim = new SolarSystemSimulation();
    expect(() => sim.step(1)).toThrow(NotInitializedError);
    expect(() => sim.getState()).toThrow(NotInitializedError);
    expect(() => sim.simulate(10)).toThrow(NotInitializedError);
    expect(() => sim.reset()).toThrow(NotInitializedError);
    expect(() => sim.getSimulationTime()).toThrow(NotInitializedError);
  });
});

describe('SolarSystemSimulation: Zeitentwicklung', () => {
  it('step schreibt Zeit und Zustand fort; Simulationszeit ist unabhängig von der Systemuhr', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'] });
    const before = sim.getBodyState('399');
    sim.step(600);
    sim.step(600);
    expect(sim.getSimulationTime().elapsedSeconds).toBe(1200);
    expect(sim.getSimulationTime().epoch.tdbSecondsSinceJ2000).toBe(1200);
    const after = sim.getBodyState('399');
    expect(Vector3.distance(before.position, after.position)).toBeGreaterThan(1e4);
    // ≈ 29,8 km/s · 1200 s
    expect(Vector3.distance(before.position, after.position) / 1200).toBeCloseTo(29.8, 0);
  });

  it('simulate rechnet exakt die gewünschte Dauer, auch mit Restschritt', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    const end = sim.simulate(1000, 300);
    expect(end.time.elapsedSeconds).toBeCloseTo(1000, 9);
    expect(end.time.epoch.tdbSecondsSinceJ2000).toBeCloseTo(1000, 9);
  });

  it('simulate mit ganzzahligem Vielfachen erzeugt keinen Restschritt durch Rundung', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    for (let i = 0; i < 100; i++) sim.simulate(0.3, 0.1);
    expect(sim.getSimulationTime().elapsedSeconds).toBeCloseTo(30, 9);
  });

  it('ist deterministisch: gleiche Eingaben liefern bitgleiche Ergebnisse', async () => {
    const run = async (): Promise<unknown> => {
      const sim = await fullSystem({ integrator: 'rk4', timeStepSeconds: 900, bodyIds: ['10', '199', '299', '399', '301', '499', '599', '501'] });
      return sim.simulate(86400 * 5);
    };
    expect(await run()).toEqual(await run());
  });

  it('Aufteilung in Teilschritte entspricht einem Gesamtlauf', async () => {
    const a = await fullSystem({ bodyIds: ['10', '399', '301'], timeStepSeconds: 600 });
    const b = await fullSystem({ bodyIds: ['10', '399', '301'], timeStepSeconds: 600 });
    a.simulate(6000);
    for (let i = 0; i < 10; i++) b.simulate(600);
    expect(b.getState().bodies).toEqual(a.getState().bodies);
  });

  it('negative Dauer rechnet rückwärts, die Epoche nimmt ab', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    sim.simulate(-3600, 600);
    expect(sim.getSimulationTime().epoch.tdbSecondsSinceJ2000).toBeCloseTo(-3600, 9);
    expect(sim.getSimulationTime().elapsedSeconds).toBeCloseTo(-3600, 9);
  });

  it('weist ungültige Zeitschritte und Dauern ab', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    expect(() => sim.setTimeStep(0)).toThrow(RangeError);
    expect(() => sim.setTimeStep(-1)).toThrow(RangeError);
    expect(() => sim.setTimeStep(Number.NaN)).toThrow(RangeError);
    expect(() => sim.step(Infinity)).toThrow(RangeError);
    expect(() => sim.simulate(Number.NaN)).toThrow(RangeError);
    expect(() => sim.simulate(10, 0)).toThrow(RangeError);
    expect(() => new SolarSystemSimulation({ timeStepSeconds: -5 })).toThrow(RangeError);
    sim.step(0);
    expect(sim.getSimulationTime().elapsedSeconds).toBe(0);
  });

  it('setTimeStep und setIntegrator wirken auf simulate', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    expect(sim.getIntegrator()).toBe('velocity-verlet');
    sim.setIntegrator('rk4');
    sim.setTimeStep(100);
    expect(sim.getIntegrator()).toBe('rk4');
    expect(sim.getTimeStep()).toBe(100);
    sim.simulate(1000);
    expect(sim.getSimulationTime().elapsedSeconds).toBeCloseTo(1000, 9);
  });

  it('Integratorwechsel mitten im Lauf liefert weiterhin konsistente Ergebnisse', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'], timeStepSeconds: 300 });
    sim.simulate(3000);
    sim.setIntegrator('rk4');
    sim.simulate(3000);
    sim.setIntegrator('velocity-verlet');
    sim.simulate(3000);
    const ref = await fullSystem({ bodyIds: ['10', '399', '301'], timeStepSeconds: 300 });
    ref.simulate(9000);
    const d = Vector3.distance(sim.getBodyState('301').position, ref.getBodyState('301').position);
    expect(d).toBeLessThan(1);
  });

  it('reset stellt Zustand und Zeit wieder her', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'] });
    const initial = sim.getState();
    sim.simulate(86400);
    expect(sim.getState()).not.toEqual(initial);
    sim.reset();
    expect(sim.getState()).toEqual(initial);
    sim.simulate(86400);
    const again = sim.getState();
    sim.reset();
    sim.simulate(86400);
    expect(sim.getState()).toEqual(again);
  });
});

describe('SolarSystemSimulation: Abfragen und Mutationsschutz', () => {
  it('getBodyState und getRelativeState', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'] });
    const earth = sim.getBodyState('399');
    const moon = sim.getBodyState('301');
    const rel = sim.getRelativeState('399', '301');
    expect(rel.position.x).toBeCloseTo(moon.position.x - earth.position.x, 6);
    expect(rel.velocity.y).toBeCloseTo(moon.velocity.y - earth.velocity.y, 12);
    // Erde–Mond: ≈ 384 400 km, ≈ 1 km/s
    expect(rel.distance).toBeGreaterThan(350_000);
    expect(rel.distance).toBeLessThan(410_000);
    expect(rel.relativeSpeed).toBeGreaterThan(0.9);
    expect(rel.relativeSpeed).toBeLessThan(1.2);
    const inverse = sim.getRelativeState('301', '399');
    expect(inverse.position.x).toBeCloseTo(-rel.position.x, 6);
    expect(() => sim.getBodyState('999')).toThrow(UnknownBodyError);
    expect(() => sim.getRelativeState('399', '1')).toThrow(UnknownBodyError);
  });

  it('gibt eingefrorene Kopien zurück; Mutationsversuche wirken nicht auf die Simulation', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    const snapshot = sim.getState();
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.bodies)).toBe(true);
    expect(Object.isFrozen(snapshot.bodies[1])).toBe(true);
    expect(Object.isFrozen(snapshot.bodies[1]!.position)).toBe(true);
    expect(() => {
      (snapshot.bodies[1]!.position as { x: number }).x = 0;
    }).toThrow(TypeError);
    expect(() => {
      (snapshot.bodies as unknown as unknown[]).push(1);
    }).toThrow(TypeError);
    sim.simulate(3600, 600);
    expect(sim.getState()).not.toEqual(snapshot);
    expect(snapshot.time.elapsedSeconds).toBe(0);
  });

  it('Momentaufnahmen bleiben nach weiterer Simulation unverändert', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399'] });
    const a = sim.getBodyState('399');
    const copy = JSON.stringify(a);
    sim.simulate(86400);
    expect(JSON.stringify(a)).toBe(copy);
  });

  it('Zustände eingegebener Vektoren werden kopiert (kein Aliasing)', () => {
    const orbit = twoBodyOrbit(10000, 0);
    const sim = makeTwoBodySimulation(orbit);
    const input = orbit.states[0]!.position as { x: number };
    input.x = 12345;
    expect(sim.getBodyState('1').position.x).not.toBe(12345);
  });
});

describe('SolarSystemSimulation: Sonnensystem mit Horizons-Anfangswerten', () => {
  it('Anfangsimpuls im JPL-Baryzentrum ist klein gegenüber der Impulsskala', async () => {
    const sim = await fullSystem({ missingGm: 'exclude' });
    const report = sim.getConservationReport();
    expect(report.relativeEnergyError).toBe(0);
    expect(report.relativeMomentumError).toBe(0);
    const bodies = sim.getState().bodies;
    const scale = bodies.reduce((sum, b) => sum + massKgFromGm(b.gm) * Vector3.length(b.velocity), 0);
    // Das Baryzentrum ist der Ursprung des Systems, daher ist P ≈ 0 (nicht katalogisierte Massen fehlen).
    expect(Vector3.length(report.current.momentum) / scale).toBeLessThan(1e-3);
    expect(Vector3.length(report.current.centerOfMass)).toBeLessThan(2e6);
  });

  it('Energie, Impuls und Drehimpuls bleiben über 30 Tage erhalten (Verlet, 10 min)', async () => {
    const sim = await fullSystem({
      missingGm: 'exclude',
      bodyIds: ['10', '199', '299', '399', '301', '499', '599', '699', '799', '899', '999'],
      timeStepSeconds: 600,
    });
    sim.simulate(30 * 86400);
    const r = sim.getConservationReport();
    expect(Math.abs(r.relativeEnergyError)).toBeLessThan(1e-8);
    expect(r.relativeMomentumError).toBeLessThan(1e-12);
    expect(r.relativeAngularMomentumError).toBeLessThan(1e-12);
  });

  it('der Schwerpunkt bewegt sich nur mit der Anfangsgeschwindigkeit des Schwerpunkts', async () => {
    const sim = await fullSystem({ missingGm: 'exclude', timeStepSeconds: 300, bodyIds: ['10', '399', '301', '599', '501'] });
    const q0 = sim.getConservedQuantities();
    sim.simulate(10 * 86400);
    const q1 = sim.getConservedQuantities();
    const expected = {
      x: q0.centerOfMass.x + q0.centerOfMassVelocity.x * 10 * 86400,
      y: q0.centerOfMass.y + q0.centerOfMassVelocity.y * 10 * 86400,
      z: q0.centerOfMass.z + q0.centerOfMassVelocity.z * 10 * 86400,
    };
    expect(Vector3.distance(q1.centerOfMass, expected)).toBeLessThan(1e-3);
  });

  it('die Erde läuft nach einem Jahr wieder in die Nähe des Ausgangspunkts (Plausibilität)', async () => {
    const sim = await fullSystem({
      missingGm: 'exclude',
      bodyIds: ['10', '199', '299', '399', '301', '499', '599', '699'],
      timeStepSeconds: 3600,
    });
    const start = sim.getBodyState('399').position;
    sim.simulate(365.25636 * 86400);
    const end = sim.getBodyState('399').position;
    // siderisches Jahr: Rückkehr bis auf Störungen (Mond, Jupiter, …) im Bereich von < 1 Mio. km (≈ 0,7 % von 1 AU)
    expect(Vector3.distance(start, end)).toBeLessThan(1e6);
  });
});

describe('SolarSystemSimulation: Zeitschritt-Bewertung', () => {
  it('ein großer Zeitschritt wird nicht automatisch als zuverlässig betrachtet', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '599', '501', '502'] });
    const small = sim.assessTimeStep(10);
    expect(small.withinGuidelines).toBe(true);
    const big = sim.assessTimeStep(3600);
    expect(big.withinGuidelines).toBe(false);
    expect(big.shortestPeriod?.bodyId).toBe('501'); // Io: ≈ 1,77 d
    expect(big.shortestPeriod!.periodSeconds / 86400).toBeCloseTo(1.769, 1);
    expect(big.warnings.length).toBeGreaterThan(0);
    expect(big.violations.map((v) => v.bodyId)).toEqual(['501', '502']);
  });

  it('erkennt Phobos als kritischen Fall (Umlaufdauer ≈ 7,65 h)', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '499', '401'] });
    const a = sim.assessTimeStep(600);
    expect(a.shortestPeriod?.bodyId).toBe('401');
    expect(a.shortestPeriod!.periodSeconds / 3600).toBeCloseTo(7.65, 1);
    expect(a.withinGuidelines).toBe(false);
    expect(sim.assessTimeStep(60).withinGuidelines).toBe(true);
  });

  it('strictTimeStep verweigert zu große Zeitschritte', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '499', '401'], strictTimeStep: true, timeStepSeconds: 3600 });
    expect(() => sim.step(3600)).toThrow(TimeStepError);
    expect(() => sim.simulate(7200)).toThrow(TimeStepError);
    expect(sim.getSimulationTime().elapsedSeconds).toBe(0);
    expect(() => sim.simulate(7200, 60)).not.toThrow();
  });
});

describe('SolarSystemSimulation: Sonderfälle', () => {
  it('identische Anfangspositionen werden bei der Initialisierung abgewiesen', () => {
    const states = [
      { bodyId: '1', position: { x: 5, y: 5, z: 5 }, velocity: { x: 0, y: 0, z: 0 } },
      { bodyId: '2', position: { x: 5, y: 5, z: 5 }, velocity: { x: 1, y: 0, z: 0 } },
    ];
    expect(() => makeTwoBodySimulation({ ...twoBodyOrbit(1000, 0), states })).toThrow(RangeError);
  });

  it('Annäherung unter die Mindestdistanz wird gemeldet statt abgeschwächt; Zustand bleibt gültig', () => {
    const states = [
      { bodyId: '1', position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
      { bodyId: '2', position: { x: 100, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
    ];
    const sim = makeTwoBodySimulation({ ...twoBodyOrbit(100, 0), states }, { timeStepSeconds: 0.001, minDistanceKm: 50 });
    expect(() => sim.simulate(10, 0.001)).toThrow(GravitySingularityError);
    const s = sim.getState();
    expect(s.time.elapsedSeconds).toBeGreaterThan(0);
    expect(s.time.elapsedSeconds).toBeLessThan(10);
    expect(Vector3.distance(s.bodies[0]!.position, s.bodies[1]!.position)).toBeGreaterThanOrEqual(50);
    expect(() => sim.step(0.001)).toThrow(GravitySingularityError);
  });

  it('nicht endliche Eingabezustände werden abgewiesen', () => {
    const orbit = twoBodyOrbit(10000, 0);
    const states = [{ ...orbit.states[0]!, position: { x: Number.NaN, y: 0, z: 0 } }, orbit.states[1]!];
    expect(() => makeTwoBodySimulation({ ...orbit, states })).toThrow(/nicht endlich/);
  });

  it('fehlende Anfangszustände bei initializeFromStates werden gemeldet', () => {
    const orbit = twoBodyOrbit(10000, 0);
    expect(() => makeTwoBodySimulation({ ...orbit, states: [orbit.states[0]!] })).toThrow(HorizonsNoEphemerisError);
  });

  it('Erhaltungsgrößen ohne Masse sind nicht definiert', async () => {
    const catalog = new CelestialBodyCatalog([{ id: '5', name: 'Staub', gm: null, gmSource: 'unbekannt' }]);
    const sim = new SolarSystemSimulation({ catalog, missingGm: 'test-particle' });
    sim.initializeFromStates(J2000, [{ bodyId: '5', position: { x: 1, y: 0, z: 0 }, velocity: { x: 0, y: 1, z: 0 } }]);
    expect(() => sim.getConservedQuantities()).toThrow(/GM = 0/);
    sim.step(10);
    expect(sim.getBodyState('5').position.x).toBe(1);
    expect(sim.getBodyState('5').position.y).toBe(10);
  });

  it('J2000-Parameter der Fixtures sind für JD 2451545.0 aufgezeichnet', () => {
    expect(fixtures.all['_meta' as keyof typeof fixtures.all]).toBeDefined();
    expect(J2000_JD).toBe('2451545.000000000000');
  });
});

describe('SolarSystemSimulation: fork', () => {
  it('fork ist unabhängig vom Original', async () => {
    const sim = await fullSystem({ bodyIds: ['10', '399', '301'] });
    sim.simulate(3600, 600);
    const copy = sim.fork();
    expect(copy.getState()).toEqual(sim.getState());
    copy.simulate(86400, 600);
    expect(sim.getSimulationTime().elapsedSeconds).toBeCloseTo(3600, 9);
    expect(copy.getSimulationTime().elapsedSeconds).toBeCloseTo(3600 + 86400, 6);
    copy.reset();
    expect(copy.getSimulationTime().elapsedSeconds).toBe(0);
  });
});

describe('SolarSystemSimulation: Skalierung', () => {
  it('rechnet mehrere hundert Körper direkt (O(N²)) und erhält Impuls und Drehimpuls', () => {
    const n = 300;
    let seed = 42;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const catalog = new CelestialBodyCatalog([]);
    const states = [];
    for (let i = 0; i < n; i++) {
      catalog.add({ id: String(i + 1), name: `K${i}`, gm: 1 + rnd() * 100, gmSource: 'Test' });
      const angle = rnd() * 2 * Math.PI;
      const radius = 1e5 * (1 + i);
      states.push({
        bodyId: String(i + 1),
        position: { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: (rnd() - 0.5) * 1e4 },
        velocity: { x: -Math.sin(angle) * 0.01, y: Math.cos(angle) * 0.01, z: 0 },
      });
    }
    const sim = new SolarSystemSimulation({ catalog, timeStepSeconds: 100 });
    sim.initializeFromStates(J2000, states);
    sim.simulate(50 * 100);
    const r = sim.getConservationReport();
    expect(sim.getBodyIds()).toHaveLength(n);
    expect(r.relativeMomentumError).toBeLessThan(1e-12);
    expect(r.relativeAngularMomentumError).toBeLessThan(1e-12);
    expect(sim.getState().bodies.every((b) => Number.isFinite(b.position.x))).toBe(true);
  });
});
