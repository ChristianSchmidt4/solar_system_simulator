export interface MusicTrack {
  /** Direkte Datei-URL. Wird erst beim Einschalten der Musik geladen. */
  readonly url: string;
  readonly title: string;
  readonly creator: string;
}

/** Public Domain Mark 1.0, Quelle: archive.org (Thomas Park, Iterationen über Erik Satie). */
export const MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    url: 'https://archive.org/download/TheGymnopediesIterations/Gymnopedies_Iteration_2.mp3',
    title: 'Gymnopédie (Iteration 2)',
    creator: 'Thomas Park, nach Erik Satie',
  },
  {
    url: 'https://archive.org/download/TheGymnopediesIterations/Gymnopedies_Iteration_8.mp3',
    title: 'Gymnopédie (Iteration 8)',
    creator: 'Thomas Park, nach Erik Satie',
  },
  {
    url: 'https://archive.org/download/TheGymnopediesIterations/Gymnopedies_Iteration_9.mp3',
    title: 'Gymnopédie (Iteration 9)',
    creator: 'Thomas Park, nach Erik Satie',
  },
  {
    url: 'https://archive.org/download/TheNocturnesIterations/Nocturnes_Iterations_2.mp3',
    title: 'Nocturne (Iteration 2)',
    creator: 'Thomas Park, nach Erik Satie',
  },
];

/** Zufälliger Titel-Index. Ist mehr als ein Titel vorhanden, ist er nie der aktuelle. */
export function pickNextTrack(count: number, current: number | null, random: () => number = Math.random): number {
  if (count <= 0) throw new RangeError('Keine Titel vorhanden');
  if (count === 1) return 0;
  if (current === null) return Math.floor(random() * count);
  const offset = 1 + Math.floor(random() * (count - 1));
  return (current + offset) % count;
}
