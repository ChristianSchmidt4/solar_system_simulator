import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATALOG,
  epochFromTdbSeconds,
  primeMeridianAngleRad,
  rotationAxisEcliptic,
  rotationNodeEcliptic,
} from '../engine/src/index.js';
import type { Epoch } from '../engine/src/index.js';
import { vectorToScene } from '../src/simulation/layout';
import { SimulationRunner } from '../src/simulation/runner';
import { parseSnapshot } from '../src/simulation/snapshot';
import { poleBasisQuaternion } from '../src/scene/surface';

const HOUR = 3600;
const earth = DEFAULT_CATALOG.get('399')!.rotation!;
const { states } = parseSnapshot(JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf8')));

function position(id: string): THREE.Vector3 {
  const state = states.find((s) => s.bodyId === id)!;
  const v = vectorToScene(state.position);
  return new THREE.Vector3(v.x, v.y, v.z);
}

/** Nullmeridian in Szenen-Koordinaten: Lokales +X, um +Y um W gedreht, dann in die Polbasis gebracht. */
function meridianDirection(epoch: Epoch): THREE.Vector3 {
  const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), primeMeridianAngleRad(earth, epoch));
  return new THREE.Vector3(1, 0, 0).applyQuaternion(spin).applyQuaternion(poleBasisQuaternion(earth));
}

function angleToSunDeg(epoch: Epoch): number {
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(poleBasisQuaternion(earth));
  const toSun = position('10').sub(position('399'));
  const inEquator = toSun.sub(axis.clone().multiplyScalar(toSun.dot(axis))).normalize();
  return THREE.MathUtils.radToDeg(meridianDirection(epoch).angleTo(inEquator));
}

describe('Nullmeridian in der Szene', () => {
  it('SphereGeometry legt die Kartenmitte (u = 0,5, Greenwich) auf +X', () => {
    const geometry = new THREE.SphereGeometry(1, 48, 32);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    let found = false;
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(uv.getX(i) - 0.5) < 1e-9 && Math.abs(position.getY(i)) < 1e-9) {
        expect(position.getX(i)).toBeCloseTo(1, 9);
        expect(position.getZ(i)).toBeCloseTo(0, 9);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('bildet +Y auf den Pol und +X auf den Knoten ab', () => {
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(poleBasisQuaternion(earth));
    const node = new THREE.Vector3(1, 0, 0).applyQuaternion(poleBasisQuaternion(earth));
    expect(axis.dot(node)).toBeCloseTo(0, 12);
    expect(axis.length()).toBeCloseTo(1, 12);
  });

  it('zeigt bei J2000.0 (UT ≈ 12 h) zur Sonne', () => {
    expect(angleToSunDeg(epochFromTdbSeconds(0))).toBeLessThan(2);
  });

  it('zeigt zwölf Stunden später von der Sonne weg', () => {
    expect(Math.abs(angleToSunDeg(epochFromTdbSeconds(12 * HOUR)) - 180)).toBeLessThan(2);
  });

  it('dreht prograd: nach sechs Stunden liegt Greenwich 90° weiter (Sonne im Westen)', () => {
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(poleBasisQuaternion(earth));
    const before = meridianDirection(epochFromTdbSeconds(0));
    const after = meridianDirection(epochFromTdbSeconds(6 * HOUR));
    expect(THREE.MathUtils.radToDeg(before.angleTo(after))).toBeCloseTo(90.0, 0);
    expect(before.clone().cross(after).dot(axis)).toBeGreaterThan(0);
  });
});

describe('Mond (gebunden rotierend)', () => {
  it('der Nullmeridian zeigt im Mittel zur Erde, die Libration bleibt unter 12°', () => {
    const moon = DEFAULT_CATALOG.get('301')!.rotation!;
    const runner = new SimulationRunner();
    const initial = parseSnapshot(JSON.parse(readFileSync(new URL('../public/data/snapshot.json', import.meta.url), 'utf8')));
    runner.initializeFromStates(initial.epoch, initial.states);
    const k = rotationAxisEcliptic(moon);
    const n = rotationNodeEcliptic(moon);
    const e = { x: k.y * n.z - k.z * n.y, y: k.z * n.x - k.x * n.z, z: k.x * n.y - k.y * n.x };
    const lons: number[] = [];
    for (let day = 0; day <= 28; day++) {
      const state = runner.getState();
      const m = state.bodies.find((b) => b.id === '301')!;
      const earthBody = state.bodies.find((b) => b.id === '399')!;
      const v = {
        x: earthBody.position.x - m.position.x,
        y: earthBody.position.y - m.position.y,
        z: earthBody.position.z - m.position.z,
      };
      const w = primeMeridianAngleRad(moon, state.time.epoch);
      const lon = Math.atan2(v.x * e.x + v.y * e.y + v.z * e.z, v.x * n.x + v.y * n.y + v.z * n.z) - w;
      lons.push(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(lon), Math.cos(lon))));
      runner.advance(86400, 0);
    }
    expect(Math.max(...lons.map(Math.abs))).toBeLessThan(12);
    expect(Math.abs(lons.reduce((a, b) => a + b, 0) / lons.length)).toBeLessThan(6);
  });
});
