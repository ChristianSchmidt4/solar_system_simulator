import { describe, expect, it } from 'vitest';
import { HorizonsClient } from '../../src/astronomy/HorizonsClient.js';
import type { FetchLike } from '../../src/astronomy/HorizonsClient.js';
import { compareStates } from '../../src/validation/Comparison.js';
import { SolarSystemSimulation } from '../../src/simulation/SolarSystemSimulation.js';
import { epochFromTdbSeconds } from '../../src/time/Epoch.js';
import type { CelestialBodyState } from '../../src/models/CelestialBody.js';
import type { StateVector } from '../../src/models/StateVector.js';
import { fixtureFetch, noSleep, queryOf, response } from '../helpers.js';

const body = (id: string, pos: [number, number, number], vel: [number, number, number], parentId?: string): CelestialBodyState => ({
  id,
  name: `B${id}`,
  gm: 1,
  gmStatus: 'known',
  parentId,
  position: { x: pos[0], y: pos[1], z: pos[2] },
  velocity: { x: vel[0], y: vel[1], z: vel[2] },
});
const ref = (pos: [number, number, number], vel: [number, number, number]): StateVector => ({
  position: { x: pos[0], y: pos[1], z: pos[2] },
  velocity: { x: vel[0], y: vel[1], z: vel[2] },
});

describe('compareStates', () => {
  it('berechnet absolute und relative Fehler in km und km/s', () => {
    const sim = [body('1', [103, 4, 0], [0, 10.5, 0])];
    const reference = new Map([['1', ref([100, 0, 0], [0, 10, 0])]]);
    const { bodies, summary } = compareStates(sim, reference);
    expect(bodies[0]!.positionError).toBe(5);
    expect(bodies[0]!.velocityError).toBe(0.5);
    expect(bodies[0]!.relativePositionError).toBeCloseTo(0.05, 15);
    expect(bodies[0]!.relativeVelocityError).toBeCloseTo(0.05, 15);
    expect(summary).toMatchObject({ maxPositionError: 5, maxPositionErrorBodyId: '1', maxVelocityError: 0.5 });
  });

  it('relative Fehler sind null, wenn die Referenz im Ursprung liegt oder ruht', () => {
    const { bodies } = compareStates([body('1', [1, 0, 0], [1, 0, 0])], new Map([['1', ref([0, 0, 0], [0, 0, 0])]]));
    expect(bodies[0]!.relativePositionError).toBeNull();
    expect(bodies[0]!.relativeVelocityError).toBeNull();
  });

  it('liefert für Monde zusätzlich den Fehler relativ zum Eltern-Körper', () => {
    const sim = [body('3', [1000, 0, 0], [0, 30, 0]), body('4', [1010, 0, 0], [0, 31, 0], '3')];
    const reference = new Map([
      ['3', ref([1000, 0, 0], [0, 30, 0])],
      ['4', ref([1008, 0, 0], [0, 31, 0])],
    ]);
    const moon = compareStates(sim, reference).bodies[1]!;
    expect(moon.relativeToParent).toMatchObject({ parentId: '3', positionError: 2, velocityError: 0 });
    expect(moon.relativeToParent!.relativePositionError).toBeCloseTo(2 / 8, 15);
  });

  it('lässt Körper ohne Referenz aus und verlangt mindestens einen Vergleich', () => {
    const sim = [body('1', [1, 0, 0], [0, 0, 0]), body('2', [2, 0, 0], [0, 0, 0])];
    expect(compareStates(sim, new Map([['1', ref([1, 0, 0], [0, 0, 0])]])).bodies).toHaveLength(1);
    expect(() => compareStates(sim, new Map())).toThrow(RangeError);
  });
});

describe('compareWithHorizons (aufgezeichnete Antworten)', () => {
  const J2000 = epochFromTdbSeconds(0);
  const client = (f: FetchLike = fixtureFetch()): HorizonsClient => new HorizonsClient({ fetch: f, sleep: noSleep, cache: true });

  it('Vergleich zum Startzeitpunkt ergibt Fehler 0', async () => {
    const sim = new SolarSystemSimulation({ client: client(), bodyIds: ['10', '399', '301', '599'] });
    await sim.initialize(J2000);
    const result = await sim.compareWithHorizons(J2000);
    expect(result.bodies).toHaveLength(4);
    for (const b of result.bodies) {
      expect(b.positionError).toBe(0);
      expect(b.velocityError).toBe(0);
    }
    expect(result.summary.maxPositionError).toBe(0);
    expect(result.elapsedSeconds).toBe(0);
  });

  it('rechnet für einen späteren Zeitpunkt auf einer Kopie und lässt die Simulation unverändert', async () => {
    const requests: string[] = [];
    const f: FetchLike = (url, init) => {
      requests.push(url);
      return fixtureFetch()(url, init);
    };
    const sim = new SolarSystemSimulation({ client: client(f), bodyIds: ['10', '399'], timeStepSeconds: 600 });
    await sim.initialize(J2000);
    requests.length = 0;
    const later = epochFromTdbSeconds(3600);
    await expect(sim.compareWithHorizons(later)).rejects.toThrow(/Fixture nur für J2000/);
    // Anfrage für den späteren Zeitpunkt in TDB-JD
    expect(Number(queryOf(requests[0]!).get('TLIST')!.replaceAll("'", ''))).toBeCloseTo(2451545 + 3600 / 86400, 9);
    expect(sim.getSimulationTime().elapsedSeconds).toBe(0);
  });

  it('Körper ohne Ephemeride werden ausgewiesen statt verglichen', async () => {
    const f: FetchLike = (url, init) =>
      queryOf(url).get('COMMAND') === "'301'"
        ? Promise.resolve(response({ body: JSON.stringify({ error: 'No ephemeris for target "Moon" prior to A.D. 1600' }) }))
        : fixtureFetch()(url, init);
    const sim = new SolarSystemSimulation({ client: client(fixtureFetch()), bodyIds: ['10', '399', '301'] });
    await sim.initialize(J2000);
    const withFailure = new SolarSystemSimulation({ client: client(f), bodyIds: ['10', '399', '301'] });
    withFailure.initializeFromStates(J2000, sim.getState().bodies.map((b) => ({ bodyId: b.id, position: b.position, velocity: b.velocity })));
    const result = await withFailure.compareWithHorizons(J2000);
    expect(result.skippedBodyIds).toEqual(['301']);
    expect(result.bodies.map((b) => b.bodyId).sort()).toEqual(['10', '399']);
  });
});
