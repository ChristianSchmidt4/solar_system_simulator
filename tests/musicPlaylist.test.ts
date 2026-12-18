import { describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, pickNextTrack } from '../src/simulation/musicPlaylist';

describe('pickNextTrack', () => {
  it('wählt beim Start einen gültigen Index', () => {
    expect(pickNextTrack(4, null, () => 0)).toBe(0);
    expect(pickNextTrack(4, null, () => 0.999)).toBe(3);
  });

  it('wiederholt den aktuellen Titel nie, wenn mehrere vorhanden sind', () => {
    for (let current = 0; current < 4; current++) {
      for (const value of [0, 0.25, 0.5, 0.999]) {
        expect(pickNextTrack(4, current, () => value)).not.toBe(current);
      }
    }
  });

  it('bleibt bei einem einzigen Titel bei diesem', () => {
    expect(pickNextTrack(1, 0, () => 0.7)).toBe(0);
  });

  it('wirft ohne Titel einen Fehler', () => {
    expect(() => pickNextTrack(0, null)).toThrow(RangeError);
  });

  it('hat für jeden Titel eine https-URL zu einer MP3-Datei', () => {
    expect(MUSIC_TRACKS.length).toBeGreaterThan(0);
    for (const track of MUSIC_TRACKS) expect(track.url).toMatch(/^https:\/\/.+\.mp3$/);
  });
});
