import { describe, expect, it } from 'vitest';
import { pickNextIndex } from '../src/audio/playlist';

describe('pickNextIndex', () => {
  it('wählt nie denselben Titel zweimal hintereinander', () => {
    let last: number | undefined;
    for (let i = 0; i < 1000; i++) {
      const next = pickNextIndex(3, last);
      expect(next).not.toBe(last);
      last = next;
    }
  });

  it('wechselt bei zwei Titeln immer zum anderen', () => {
    expect(pickNextIndex(2, 0)).toBe(1);
    expect(pickNextIndex(2, 1)).toBe(0);
  });

  it('nutzt den Zufallswert gleichmäßig über die möglichen Titel', () => {
    expect(pickNextIndex(3, 1, () => 0)).toBe(0);
    expect(pickNextIndex(3, 1, () => 0.99)).toBe(2);
  });

  it('wählt ohne letzten Titel aus allen', () => {
    expect(pickNextIndex(3, undefined, () => 0.99)).toBe(2);
  });

  it('bleibt bei nur einem Titel beim selben', () => {
    expect(pickNextIndex(1, 0)).toBe(0);
  });
});
