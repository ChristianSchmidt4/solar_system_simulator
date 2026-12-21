export const PLAYLIST = [
  'space-ambient-background-music.mp3',
  'duduk-atmospheric-soundscape.mp3',
  'cinematic-underscore-emotional.mp3',
  'flute-hypnosis-deep-relaxation.mp3',
] as const;

/** Zufälliger Titel, der nicht dem zuletzt gespielten entspricht. Ohne `last` ist jeder Titel möglich. */
export function pickNextIndex(count: number, last: number | undefined, random: () => number = Math.random): number {
  const candidates = Array.from({ length: count }, (_, index) => index).filter((index) => index !== last);
  if (candidates.length === 0) return 0;
  const pick = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  return candidates[pick];
}
