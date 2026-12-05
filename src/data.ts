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

// The first 10 songs of a year form the 10-song mode, so slice before reordering.
export function songsFor(year: number, limit: number): Song[] {
  const seen = new Set<string>();
  const firsts: Song[] = [];
  const repeats: Song[] = [];
  for (const song of (byYear.get(year) ?? []).slice(0, limit)) {
    // An artist's second song goes to the back, so one band doesn't take two cards in a row.
    (seen.has(song.artist) ? repeats : firsts).push(song);
    seen.add(song.artist);
  }
  return [...firsts, ...repeats];
}

export function findSong(id: string): Song | undefined {
  return songs.find((s) => s.id === id);
}
