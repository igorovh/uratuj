import { FULL_SIZE, SIZES, type Size } from "./data";

export type YearStats = { total: number; counts: Record<string, number> };
/** Votes cast in each version of the game, by year and song. */
export type Stats = Partial<Record<Size, Record<number, Record<string, number>>>>;
/** `years` holds the 20-song version, the only one that existed before; `shorter` the others. */
export type StatsResponse = { years: Record<number, YearStats>; shorter?: Stats };

type Votes = Record<number, string>;

export function formatShare(share: number) {
  const percent = Math.round(share * 100);
  if (percent === 0 && share > 0) return "<1%";
  if (percent === 100 && share < 1) return ">99%";
  return `${percent}%`;
}

/** Old songs can still have votes. Only a clear winner on this list gets played. */
export function winningSong(songIds: string[], counts: YearStats["counts"]) {
  const max = Math.max(0, ...songIds.map((id) => counts[id] ?? 0));
  const leaders = songIds.filter((id) => counts[id] === max);
  return max > 0 && leaders.length === 1 ? leaders[0] : null;
}

/** A vote as remembered in the browser: the bare song ID in the full version, "id@5" in a shorter one. */
export const voteKey = (songId: string, size: Size = FULL_SIZE) => (size === FULL_SIZE ? songId : `${songId}@${size}`);

export function parseVote(key: string): { songId: string; size: Size } {
  const [songId, size] = key.split("@");
  return { songId, size: SIZES.find((s) => s === Number(size)) ?? FULL_SIZE };
}

export function fromResponse({ years, shorter }: StatsResponse): Stats {
  return { ...shorter, [FULL_SIZE]: Object.fromEntries(Object.entries(years).map(([year, y]) => [year, y.counts])) };
}

/**
 * Shares for one list of songs. Someone who chose from a longer list also saw these songs, so those votes count;
 * votes from shorter lists don't. A list longer than its version holds an extra saved song, which only the full one had.
 */
export function yearStats(stats: Stats | null, year: number, songIds: string[], size: Size = FULL_SIZE): YearStats {
  const from = songIds.length > size ? FULL_SIZE : size;
  const listed = new Set(songIds);
  const out: YearStats = { total: 0, counts: {} };
  for (const version of SIZES) {
    if (version < from) continue;
    for (const [id, n] of Object.entries(stats?.[version]?.[year] ?? {})) {
      // The full version keeps counting votes for songs that have since left the list.
      if (!listed.has(id) && size !== FULL_SIZE) continue;
      out.counts[id] = (out.counts[id] ?? 0) + n;
      out.total += n;
    }
  }
  return out;
}

/** Adds votes the stats don't include yet, so a fresh save shows up in the shares at once. */
export function withUnsent(stats: Stats, votes: Votes, sent: Votes): Stats {
  const out: Stats = { ...stats };
  const bump = (key: string, year: number, by: number) => {
    const { songId, size } = parseVote(key);
    const counts = { ...out[size]?.[year] };
    counts[songId] = Math.max(0, (counts[songId] ?? 0) + by);
    out[size] = { ...out[size], [year]: counts };
  };
  for (const [key, vote] of Object.entries(votes)) {
    const year = Number(key);
    if (sent[year] === vote) continue;
    if (sent[year]) bump(sent[year], year, -1);
    bump(vote, year, 1);
  }
  return out;
}
