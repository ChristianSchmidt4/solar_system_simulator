import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../../src/astronomy/CelestialBodyCatalog.js';
import { interpretResponse } from '../../src/astronomy/HorizonsClient.js';
import {
  primeMeridianAngleRad,
  rotationAxisEcliptic,
  rotationNodeEcliptic,
} from '../../src/astronomy/BodyRotation.js';
import type { Vec3 } from '../../src/math/Vector3.js';
import { epochFromTdbSeconds } from '../../src/time/Epoch.js';
import type { Epoch } from '../../src/time/Epoch.js';
import { fixtures } from '../helpers.js';

const HOUR = 3600;
const J2000 = epochFromTdbSeconds(0);

function stateAt(bodyId: string): Vec3 {
  const state = interpretResponse(JSON.stringify(fixtures.all[bodyId]), bodyId, J2000);
  return state.position;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/** Richtung des Nullmeridians (Prograde Drehung um die Polachse, Winkel W). */
function meridianDirection(epoch: Epoch): Vec3 {
  const earth = DEFAULT_CATALOG.get('399')!.rotation!;
  const w = primeMeridianAngleRad(earth, epoch);
  const k = rotationAxisEcliptic(earth);
  const n = rotationNodeEcliptic(earth);
  return add(scale(n, Math.cos(w)), scale(cross(k, n), Math.sin(w)));
}

/** Winkel (Grad) zwischen dem Nullmeridian und der Sonnenrichtung in der Äquatorebene. */
function angleToSunDeg(epoch: Epoch): number {
  const k = rotationAxisEcliptic(DEFAULT_CATALOG.get('399')!.rotation!);
  const toSun = sub(stateAt('10'), stateAt('399'));
  const inPlane = sub(toSun, scale(k, dot(toSun, k)));
  const cos = dot(meridianDirection(epoch), inPlane) / Math.hypot(inPlane.x, inPlane.y, inPlane.z);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

describe('Nullmeridian und Sonne (Fixtures J2000.0)', () => {
  it('zeigt bei J2000.0 (UT ≈ 12 h) zur Sonne', () => {
    expect(angleToSunDeg(J2000)).toBeLessThan(2);
  });

  it('zeigt zwölf Stunden später von der Sonne weg', () => {
    const later = epochFromTdbSeconds(12 * HOUR);
    expect(Math.abs(angleToSunDeg(later) - 180)).toBeLessThan(2);
  });
});
