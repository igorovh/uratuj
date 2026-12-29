import fallbackRanking from "./data/ranking.json";
import rawSongs from "./data/songs.json";

export type Song = {
  id: string;
  year: number;
  artist: string;
  title: string;
  itunesId: number | null;
  art: string | null;
  preview: string | null;
  /** Missing means the Apple preview; "youtube" plays `youtube` and keeps the preview as a fallback. */
  source?: "apple" | "youtube";
  youtube?: { id: string; start: number };
};

export const FIRST_YEAR = 1980;
export const LAST_YEAR = 2026;
export const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

const songs = rawSongs as Song[];
const byYear = new Map<number, Song[]>();
for (const song of songs) {
  byYear.set(song.year, [...(byYear.get(song.year) ?? []), song]);
}

export const SIZES = [5, 10, 15, 20] as const;
export type Size = (typeof SIZES)[number];
export const FULL_SIZE: Size = 20;
export type Ranking = Readonly<Record<number, readonly string[]>>;

/** The year's `size` top songs, in the usual order so the list doesn't give the ranking away; `keep` always stays in. */
export function songsFor(year: number, size: Size = FULL_SIZE, keep?: string, ranking: Ranking = fallbackRanking): Song[] {
  const all = (byYear.get(year) ?? []).slice(0, FULL_SIZE);
  const top = size === FULL_SIZE ? null : new Set(ranking[year]?.slice(0, size));
  const chosen = top ? all.filter((s) => top.has(s.id) || s.id === keep) : all;
  const seen = new Set<string>();
  const firsts: Song[] = [];
  const repeats: Song[] = [];
  for (const song of chosen) {
    // An artist's second song goes to the back, so one band doesn't take two cards in a row.
    (seen.has(song.artist) ? repeats : firsts).push(song);
    seen.add(song.artist);
  }
  return [...firsts, ...repeats];
}

export function findSong(id: string): Song | undefined {
  return songs.find((s) => s.id === id);
}
