import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG, epochFromTdbSeconds, primeMeridianAngleRad } from '../engine/src/index.js';
import type { Epoch } from '../engine/src/index.js';
import { vectorToScene } from '../src/simulation/layout';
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
