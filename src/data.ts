import rawSongs from "./data/songs.json";

export type Song = {
  id: string;
  year: number;
  artist: string;
  title: string;
  art: string | null;
  preview: string | null;
};

export const FIRST_YEAR = 1980;
export const LAST_YEAR = 2025;
export const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

const songs = rawSongs as Song[];
const byYear = new Map<number, Song[]>();
for (const song of songs) {
  byYear.set(song.year, [...(byYear.get(song.year) ?? []), song]);
}

// An artist's second song goes to the back, so the 5-per-year mode doesn't spend two slots on one band.
for (const [year, list] of byYear) {
  const seen = new Set<string>();
  const firsts: Song[] = [];
  const repeats: Song[] = [];
  for (const song of list) {
    (seen.has(song.artist) ? repeats : firsts).push(song);
    seen.add(song.artist);
  }
  byYear.set(year, [...firsts, ...repeats]);
}

export function songsFor(year: number, limit: number): Song[] {
  return (byYear.get(year) ?? []).slice(0, limit);
}

export function findSong(id: string): Song | undefined {
  return songs.find((s) => s.id === id);
}
