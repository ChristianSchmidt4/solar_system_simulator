import { describe, expect, it } from 'vitest';
import { celestialAxesScene } from '../src/simulation/sky';

const OBLIQUITY_RAD = (84381.448 / 3600) * (Math.PI / 180);

describe('celestialAxesScene', () => {
  it('kippt den Himmelsnordpol um die Ekliptikschiefe gegen die Szenen-Vertikale', () => {
    const { pole } = celestialAxesScene();
    expect(pole.y).toBeCloseTo(Math.cos(OBLIQUITY_RAD), 9);
    expect(pole.z).toBeCloseTo(-Math.sin(OBLIQUITY_RAD), 9);
    expect(pole.x).toBeCloseTo(0, 12);
  });

  it('liegt der Frühlingspunkt in der Ekliptikebene (Szenen-Y = 0)', () => {
    const { equinox } = celestialAxesScene();
    expect(equinox.x).toBeCloseTo(1, 12);
    expect(equinox.y).toBeCloseTo(0, 12);
    expect(equinox.z).toBeCloseTo(0, 12);
  });

  it('steht Pol senkrecht zum Frühlingspunkt', () => {
    const { pole, equinox } = celestialAxesScene();
    expect(pole.x * equinox.x + pole.y * equinox.y + pole.z * equinox.z).toBeCloseTo(0, 12);
  });
});
