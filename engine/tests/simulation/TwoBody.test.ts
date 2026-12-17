import { describe, expect, it } from 'vitest';
import { Vector3 } from '../../src/math/Vector3.js';
import { GM_A, GM_B, makeTwoBodySimulation, twoBodyOrbit } from './testSystems.js';

function relative(sim: ReturnType<typeof makeTwoBodySimulation>) {
  return sim.getRelativeState('1', '2');
}

describe('Zweikörperproblem', () => {
  it.each(['velocity-verlet', 'rk4'] as const)('Kreisbahn (%s): konstanter Abstand und geschlossener Umlauf', (integrator) => {
    const orbit = twoBodyOrbit(10000, 0);
    const steps = 2000;
    const sim = makeTwoBodySimulation(orbit, { integrator, timeStepSeconds: orbit.period / steps });
    let minR = Infinity;
    let maxR = 0;
    for (let i = 0; i < steps; i++) {
      sim.step(sim.getTimeStep());
      const r = relative(sim).distance;
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
    }
    expect((maxR - minR) / orbit.separation).toBeLessThan(1e-5);
    const rel = relative(sim);
    expect(Vector3.distance(rel.position, { x: orbit.separation, y: 0, z: 0 })).toBeLessThan(1);
    expect(sim.getSimulationTime().elapsedSeconds).toBeCloseTo(orbit.period, 6);
  });

  it('Kreisbahn: Relativgeschwindigkeit entspricht √(μ/r)', () => {
    const orbit = twoBodyOrbit(10000, 0);
    const sim = makeTwoBodySimulation(orbit);
    expect(relative(sim).relativeSpeed).toBeCloseTo(Math.sqrt((GM_A + GM_B) / 10000), 12);
  });

  it.each(['velocity-verlet', 'rk4'] as const)('elliptische Bahn (%s): Apoapsis, Periapsis und Umlaufdauer', (integrator) => {
    const orbit = twoBodyOrbit(8000, 0.5);
    const rApo = orbit.semiMajorAxis * (1 + orbit.eccentricity);
    const steps = 20000;
    const sim = makeTwoBodySimulation(orbit, { integrator, timeStepSeconds: orbit.period / steps });

    sim.simulate(orbit.period / 2, orbit.period / steps);
    expect(relative(sim).distance).toBeCloseTo(rApo, -1);
    expect(Math.abs(relative(sim).distance - rApo) / rApo).toBeLessThan(2e-4);

    sim.simulate(orbit.period / 2, orbit.period / steps);
    expect(Math.abs(relative(sim).distance - 8000) / 8000).toBeLessThan(2e-4);
  });

  it('elliptische Bahn: Keplersches Flächengesetz (Drehimpuls je Masse konstant)', () => {
    const orbit = twoBodyOrbit(8000, 0.5);
    const sim = makeTwoBodySimulation(orbit, { timeStepSeconds: orbit.period / 10000 });
    const h = (): number => {
      const r = relative(sim);
      return Vector3.length(Vector3.cross(r.position, r.velocity));
    };
    const h0 = h();
    for (let i = 0; i < 12; i++) {
      sim.simulate(orbit.period / 12);
      expect(Math.abs(h() - h0) / h0).toBeLessThan(1e-9);
    }
  });

  it('Energie bleibt bei Velocity Verlet beschränkt, Impuls und Drehimpuls bleiben erhalten', () => {
    const orbit = twoBodyOrbit(8000, 0.3);
    const sim = makeTwoBodySimulation(orbit, { timeStepSeconds: orbit.period / 2000 });
    let maxE = 0;
    for (let i = 0; i < 20 * 2000; i++) {
      sim.step(sim.getTimeStep());
      if (i % 100 === 0) maxE = Math.max(maxE, Math.abs(sim.getConservationReport().relativeEnergyError));
    }
    const report = sim.getConservationReport();
    expect(maxE).toBeLessThan(1e-4);
    expect(Math.abs(report.relativeEnergyError)).toBeLessThan(1e-4);
    expect(report.relativeMomentumError).toBeLessThan(1e-13);
    expect(report.relativeAngularMomentumError).toBeLessThan(1e-12);
  });

  it('RK4 hat bei gleichem Zeitschritt den kleineren Positionsfehler nach einem geschlossenen Umlauf', () => {
    const orbit = twoBodyOrbit(8000, 0.3);
    const dt = orbit.period / 400;
    const errors = (['velocity-verlet', 'rk4'] as const).map((integrator) => {
      const sim = makeTwoBodySimulation(orbit, { integrator, timeStepSeconds: dt });
      sim.simulate(orbit.period);
      return Vector3.distance(sim.getRelativeState('1', '2').position, { x: 8000, y: 0, z: 0 });
    });
    expect(errors[1]).toBeLessThan(errors[0]! / 10);
  });

  it.each([0, 0.5, 0.3])('Bahnexzentrizität e=%s wird aus dem Relativzustand zurückgewonnen', (e) => {
    const orbit = twoBodyOrbit(8000, e);
    const sim = makeTwoBodySimulation(orbit, { timeStepSeconds: orbit.period / 2000 });
    expect(sim.assessTimeStep().shortestPeriod!.eccentricity).toBeCloseTo(e, 10);
    sim.simulate(0.37 * orbit.period, orbit.period / 2000);
    expect(Math.abs(sim.assessTimeStep().shortestPeriod!.eccentricity - e)).toBeLessThan(1e-4);
  });

  it('baryzentrische Bewegung: Schwerpunkt ruht, Körper kreisen um den gemeinsamen Schwerpunkt', () => {
    const orbit = twoBodyOrbit(10000, 0.2);
    const sim = makeTwoBodySimulation(orbit, { timeStepSeconds: orbit.period / 2000 });
    sim.simulate(3.7 * orbit.period);
    const q = sim.getConservedQuantities();
    expect(Vector3.length(q.centerOfMass)).toBeLessThan(1e-6);
    expect(Vector3.length(q.centerOfMassVelocity)).toBeLessThan(1e-12);
    const [a, b] = sim.getState().bodies;
    // GM_A · r_A + GM_B · r_B = 0
    expect(Math.abs(GM_A * a!.position.x + GM_B * b!.position.x)).toBeLessThan(1e-3);
    // Abstandsverhältnis = umgekehrtes Massenverhältnis
    expect(Vector3.length(a!.position) / Vector3.length(b!.position)).toBeCloseTo(GM_B / GM_A, 9);
  });

  it('Schwerpunkt mit Drift: bewegt sich gleichförmig (Galilei-Invarianz)', () => {
    const orbit = twoBodyOrbit(10000, 0);
    const drift = { x: 1.5, y: -0.5, z: 0.25 };
    const shifted = orbit.states.map((s) => ({
      ...s,
      velocity: { x: s.velocity.x + drift.x, y: s.velocity.y + drift.y, z: s.velocity.z + drift.z },
    }));
    const sim = makeTwoBodySimulation({ ...orbit, states: shifted }, { timeStepSeconds: 100 });
    sim.simulate(5000, 100);
    const q = sim.getConservedQuantities();
    expect(q.centerOfMass.x).toBeCloseTo(drift.x * 5000, 5);
    expect(q.centerOfMass.y).toBeCloseTo(drift.y * 5000, 5);
    expect(q.centerOfMass.z).toBeCloseTo(drift.z * 5000, 5);
  });

  it('Rückwärtsrechnung kehrt zum Ausgangszustand zurück', () => {
    const orbit = twoBodyOrbit(8000, 0.4);
    const sim = makeTwoBodySimulation(orbit, { timeStepSeconds: orbit.period / 4000 });
    const start = sim.getState();
    sim.simulate(1.3 * orbit.period);
    expect(sim.getSimulationTime().elapsedSeconds).toBeGreaterThan(0);
    sim.simulate(-1.3 * orbit.period);
    const end = sim.getState();
    expect(Math.abs(sim.getSimulationTime().elapsedSeconds)).toBeLessThan(1e-6);
    for (let i = 0; i < 2; i++) {
      expect(Vector3.distance(end.bodies[i]!.position, start.bodies[i]!.position)).toBeLessThan(1e-3);
    }
  });
});
