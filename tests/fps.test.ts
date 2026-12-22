import { describe, expect, it } from 'vitest';
import { FPS_WINDOW_MS, FpsCounter, formatFps } from '../src/simulation/fps';

describe('FpsCounter', () => {
  it('liefert erst, wenn das Mittelungsfenster voll ist', () => {
    const counter = new FpsCounter();
    expect(counter.push(FPS_WINDOW_MS - 1)).toBeNull();
    expect(counter.push(1)).not.toBeNull();
  });

  it('mittelt die Bildrate über das Fenster', () => {
    const counter = new FpsCounter();
    const frameMs = 1000 / 60;
    let fps: number | null = null;
    for (let i = 0; fps === null; i += 1) {
      fps = counter.push(frameMs);
    }
    expect(fps).toBeCloseTo(60, 6);
  });

  it('beginnt nach einem Wert ein neues Fenster', () => {
    const counter = new FpsCounter();
    let first: number | null = null;
    while (first === null) first = counter.push(20);
    expect(first).toBeCloseTo(50, 6);
    expect(counter.push(20)).toBeNull();
  });

  it('verwirft die laufende Messung beim Zurücksetzen', () => {
    const counter = new FpsCounter();
    counter.push(400);
    counter.reset();
    expect(counter.push(200)).toBeNull();
  });
});

describe('formatFps', () => {
  it('rundet auf ganze Zahlen', () => {
    expect(formatFps(59.6)).toBe('FPS: 60');
    expect(formatFps(30.2)).toBe('FPS: 30');
  });
});
