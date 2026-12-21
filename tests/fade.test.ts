import { describe, expect, it } from 'vitest';
import { FADE_MS, GESTURE_HOLD_MS, OverlayFade } from '../src/simulation/fade';

function run(fade: OverlayFade, totalMs: number, pinned: boolean, gesture: boolean): number {
  let level = 0;
  for (let t = 0; t < totalMs; t += 1) level = fade.update(1, pinned, gesture);
  return level;
}

describe('OverlayFade', () => {
  it('blendet während der Geste linear ein und erreicht 1 nach FADE_MS', () => {
    const fade = new OverlayFade();
    expect(run(fade, FADE_MS / 2, false, true)).toBeCloseTo(0.5);
    expect(run(fade, FADE_MS, false, true)).toBe(1);
  });

  it('hält nach dem Ende der Geste voll, dann blendet es in FADE_MS aus', () => {
    const fade = new OverlayFade();
    run(fade, FADE_MS, false, true);
    expect(run(fade, GESTURE_HOLD_MS, false, false)).toBe(1);
    expect(run(fade, FADE_MS / 2, false, false)).toBeCloseTo(0.5);
    expect(run(fade, FADE_MS / 2, false, false)).toBe(0);
  });

  it('startet bei einer neuen Geste während des Ausblendens von der aktuellen Stärke', () => {
    const fade = new OverlayFade();
    run(fade, FADE_MS, false, true);
    run(fade, GESTURE_HOLD_MS + FADE_MS / 2, false, false);
    expect(run(fade, 1, false, true)).toBeCloseTo(0.5 + 1 / FADE_MS, 6);
  });

  it('hält ein angeheftetes Overlay ohne Ausblenden', () => {
    const fade = new OverlayFade();
    expect(run(fade, FADE_MS, true, false)).toBe(1);
    expect(run(fade, GESTURE_HOLD_MS * 4, true, false)).toBe(1);
  });

  it('schaltet mit cut sofort ab', () => {
    const fade = new OverlayFade();
    run(fade, FADE_MS, true, false);
    fade.cut();
    expect(fade.update(1, false, false)).toBe(0);
  });
});
