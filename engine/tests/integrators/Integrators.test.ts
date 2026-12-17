import { describe, expect, it } from 'vitest';
import { IntegratorState } from '../../src/integrators/Integrator.js';
import type { AccelerationFunction, Integrator } from '../../src/integrators/Integrator.js';
import { RungeKutta4 } from '../../src/integrators/RungeKutta4.js';
import { VelocityVerlet } from '../../src/integrators/VelocityVerlet.js';
import { createIntegrator } from '../../src/integrators/index.js';
import { computeAccelerations } from '../../src/physics/Gravity.js';

/** Harmonischer Oszillator a = −ω²x, exakte Lösung x = cos(ωt). */
const OMEGA = 2;
const oscillator: AccelerationFunction = (x, out) => {
  for (let k = 0; k < x.length; k++) out[k] = -OMEGA * OMEGA * x[k]!;
};

function oscillatorState(): IntegratorState {
  const s = new IntegratorState(1);
  s.positions.set([1, 0, 0]);
  s.velocities.set([0, 0, 0]);
  return s;
}

function run(integrator: Integrator, state: IntegratorState, t: number, h: number, acc: AccelerationFunction): void {
  const n = Math.round(Math.abs(t / h));
  for (let i = 0; i < n; i++) integrator.step(state, h, acc);
}

describe.each([
  ['Velocity Verlet', () => new VelocityVerlet(), 2],
  ['RK4', () => new RungeKutta4(), 4],
] as const)('%s', (_name, make, order) => {
  it('konvergiert mit der erwarteten Ordnung', () => {
    const errorFor = (h: number): number => {
      const s = oscillatorState();
      run(make(), s, 1, h, oscillator);
      return Math.abs(s.positions[0]! - Math.cos(OMEGA * 1));
    };
    const e1 = errorFor(0.02);
    const e2 = errorFor(0.01);
    const observed = Math.log2(e1 / e2);
    expect(observed).toBeGreaterThan(order - 0.3);
    expect(observed).toBeLessThan(order + 0.5);
  });

  it('ist deterministisch (bitgleiche Ergebnisse)', () => {
    const a = oscillatorState();
    const b = oscillatorState();
    run(make(), a, 5, 0.01, oscillator);
    run(make(), b, 5, 0.01, oscillator);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.velocities)).toEqual(Array.from(b.velocities));
  });

  it('schreibt die Zeit fort: konstante Beschleunigung ergibt x = x0 + v0·t + ½·a·t²', () => {
    const s = new IntegratorState(1);
    s.positions.set([10, 0, 0]);
    s.velocities.set([2, 0, 0]);
    const constant: AccelerationFunction = (_x, out) => {
      out.fill(0);
      out[0] = 3;
    };
    run(make(), s, 4, 0.5, constant);
    expect(s.positions[0]).toBeCloseTo(10 + 2 * 4 + 0.5 * 3 * 16, 12);
    expect(s.velocities[0]).toBeCloseTo(2 + 3 * 4, 12);
  });

  it('ist zeitumkehrbar: vorwärts und rückwärts führt zum Ausgangszustand', () => {
    const s = oscillatorState();
    s.velocities.set([0.3, 0.1, -0.2]);
    s.positions.set([1, 0.5, -0.4]);
    const integrator = make();
    const x0 = Array.from(s.positions);
    const v0 = Array.from(s.velocities);
    run(integrator, s, 3, 0.01, oscillator);
    s.invalidateAccelerations();
    run(integrator, s, 3, -0.01, oscillator);
    for (let k = 0; k < 3; k++) {
      expect(s.positions[k]).toBeCloseTo(x0[k]!, 8);
      expect(s.velocities[k]).toBeCloseTo(v0[k]!, 8);
    }
  });

  it('allokiert nach dem ersten Schritt keine neuen Arrays und ändert die Arrays in place', () => {
    const s = oscillatorState();
    const { positions, velocities } = s;
    const integrator = make();
    integrator.step(s, 0.01, oscillator);
    integrator.step(s, 0.01, oscillator);
    expect(s.positions).toBe(positions);
    expect(s.velocities).toBe(velocities);
  });
});

describe('Vergleich der Integratoren', () => {
  const energy = (s: IntegratorState): number =>
    0.5 * s.velocities[0]! ** 2 + 0.5 * OMEGA ** 2 * s.positions[0]! ** 2;

  it('Velocity Verlet: Energiefehler bleibt über viele Perioden beschränkt', () => {
    const s = oscillatorState();
    const e0 = energy(s);
    let maxError = 0;
    const vv = new VelocityVerlet();
    for (let i = 0; i < 200_000; i++) {
      vv.step(s, 0.05, oscillator);
      maxError = Math.max(maxError, Math.abs(energy(s) - e0) / e0);
    }
    expect(maxError).toBeLessThan(0.01);
  });

  it('RK4 ist bei gleichem Zeitschritt lokal genauer, Verlet ist in der Langzeitenergie stabiler', () => {
    const h = 0.1;
    const sv = oscillatorState();
    const sr = oscillatorState();
    run(new VelocityVerlet(), sv, 1, h, oscillator);
    run(new RungeKutta4(), sr, 1, h, oscillator);
    const exact = Math.cos(OMEGA);
    expect(Math.abs(sr.positions[0]! - exact)).toBeLessThan(Math.abs(sv.positions[0]! - exact));

    const longH = 0.3;
    const lv = oscillatorState();
    const lr = oscillatorState();
    const e0 = energy(lv);
    const vv = new VelocityVerlet();
    const rk = new RungeKutta4();
    let vvMax = 0;
    for (let i = 0; i < 100_000; i++) {
      vv.step(lv, longH, oscillator);
      rk.step(lr, longH, oscillator);
      vvMax = Math.max(vvMax, Math.abs(energy(lv) - e0) / e0);
    }
    const rkDrift = Math.abs(energy(lr) - e0) / e0;
    expect(vvMax).toBeLessThan(0.1);
    expect(rkDrift).toBeGreaterThan(0.5);
  });

  it('createIntegrator liefert die richtigen Typen und weist unbekannte ab', () => {
    expect(createIntegrator('velocity-verlet').type).toBe('velocity-verlet');
    expect(createIntegrator('rk4').type).toBe('rk4');
    expect(() => createIntegrator('euler' as never)).toThrow(RangeError);
  });

  it('beide Integratoren erfüllen das gemeinsame Interface und lassen sich austauschen', () => {
    const integrators: Integrator[] = [new VelocityVerlet(), new RungeKutta4()];
    for (const integrator of integrators) {
      const s = oscillatorState();
      integrator.step(s, 0.01, oscillator);
      expect(s.positions[0]).toBeLessThan(1);
      expect(integrator.forceEvaluationsPerStep).toBeGreaterThan(0);
    }
  });

  it('Verlet verwendet pro Schritt nur eine neue Kraftauswertung', () => {
    let calls = 0;
    const counting: AccelerationFunction = (x, out) => {
      calls++;
      oscillator(x, out);
    };
    const s = oscillatorState();
    const vv = new VelocityVerlet();
    vv.step(s, 0.01, counting);
    expect(calls).toBe(2); // erster Schritt: Startbeschleunigung + Endbeschleunigung
    calls = 0;
    vv.step(s, 0.01, counting);
    vv.step(s, 0.01, counting);
    expect(calls).toBe(2);
    const rk = new RungeKutta4();
    calls = 0;
    const s2 = oscillatorState();
    rk.step(s2, 0.01, counting);
    expect(calls).toBe(4);
  });
});

describe('Zweikörperproblem mit den Integratoren', () => {
  const GM = 398600.435436;
  const gm = Float64Array.from([GM, 0]);
  const gravity: AccelerationFunction = (x, out) => computeAccelerations(x, gm, out);

  it('Kreisbahn: konstanter Radius und Umlauf schließt sich nach einer Periode', () => {
    const r = 7000;
    const v = Math.sqrt(GM / r);
    const period = 2 * Math.PI * Math.sqrt(r ** 3 / GM);
    for (const make of [() => new VelocityVerlet(), () => new RungeKutta4()]) {
      const s = new IntegratorState(2);
      s.positions.set([0, 0, 0, r, 0, 0]);
      s.velocities.set([0, 0, 0, 0, v, 0]);
      const steps = 2000;
      const h = period / steps;
      const integrator = make();
      let minR = Infinity;
      let maxR = 0;
      for (let i = 0; i < steps; i++) {
        integrator.step(s, h, gravity);
        const rr = Math.hypot(s.positions[3]!, s.positions[4]!, s.positions[5]!);
        minR = Math.min(minR, rr);
        maxR = Math.max(maxR, rr);
      }
      expect((maxR - minR) / r).toBeLessThan(1e-5);
      expect(Math.hypot(s.positions[3]! - r, s.positions[4]!)).toBeLessThan(r * 1e-4);
    }
  });

  it('Umlaufdauer entspricht dem dritten Keplerschen Gesetz', () => {
    const r = 42164;
    const v = Math.sqrt(GM / r);
    const period = 2 * Math.PI * Math.sqrt(r ** 3 / GM);
    expect(period / 3600).toBeCloseTo(23.93, 1);
    const s = new IntegratorState(2);
    s.positions.set([0, 0, 0, r, 0, 0]);
    s.velocities.set([0, 0, 0, 0, v, 0]);
    const vv = new VelocityVerlet();
    const h = 30;
    let t = 0;
    let crossings = 0;
    let prevY = s.positions[4]!;
    while (t < 1.5 * period) {
      vv.step(s, h, gravity);
      t += h;
      const y = s.positions[4]!;
      if (prevY < 0 && y >= 0) {
        crossings++;
        expect(Math.abs(t - period) / period).toBeLessThan(1e-3);
      }
      prevY = y;
    }
    expect(crossings).toBe(1);
  });
});
