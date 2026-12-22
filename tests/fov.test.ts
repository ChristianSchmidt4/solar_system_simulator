import { describe, expect, it } from 'vitest';
import {
  FOV_MAX_DEG,
  FOV_MIN_DEG,
  FOV_SLIDER_MAX,
  FOV_SLIDER_MIN,
  fovFromSliderExponent,
  formatFov,
  sliderExponentFromFov,
} from '../src/simulation/fov';

describe('Blickwinkel-Schieberegler', () => {
  it('deckt 0,1° bis 75° ab', () => {
    expect(fovFromSliderExponent(FOV_SLIDER_MIN)).toBeCloseTo(FOV_MIN_DEG, 10);
    expect(fovFromSliderExponent(FOV_SLIDER_MAX)).toBeCloseTo(FOV_MAX_DEG, 10);
  });

  it('ist exponentiell: gleiche Schritte ergeben gleiche Faktoren', () => {
    const mid = (FOV_SLIDER_MIN + FOV_SLIDER_MAX) / 2;
    expect(fovFromSliderExponent(mid)).toBeCloseTo(Math.sqrt(FOV_MIN_DEG * FOV_MAX_DEG), 2);
  });

  it('rechnet Grad und Schieberposition ineinander um', () => {
    expect(fovFromSliderExponent(sliderExponentFromFov(50))).toBeCloseTo(50, 2);
  });

  it('rundet auf vier signifikante Stellen', () => {
    expect(fovFromSliderExponent(Math.log10(12.345678))).toBe(12.35);
  });
});

describe('formatFov', () => {
  it('zeigt eine Nachkommastelle ab 1° und zwei darunter', () => {
    expect(formatFov(50)).toBe('50°');
    expect(formatFov(1.5)).toBe('1,5°');
    expect(formatFov(0.1)).toBe('0,1°');
    expect(formatFov(0.25)).toBe('0,25°');
  });
});
