import videoViews from "../data/youtube/views.json";
import type { Ranking } from "./data";
import songs from "./data/songs.json";
import type { StatsResponse } from "./voteStats";

const views: Record<string, number | null> = videoViews;

/** Only the full ballot gives every song a chance to enter the shorter lists. */
export function rankSongs(years: StatsResponse["years"]): Ranking {
  const ranking: Record<number, string[]> = {};
  for (const { year, id } of songs) (ranking[year] ??= []).push(id);
  for (const [year, ids] of Object.entries(ranking)) {
    const votes = years[Number(year)]?.counts ?? {};
    ids.sort((a, b) => (votes[b] ?? 0) - (votes[a] ?? 0) || (views[b] ?? 0) - (views[a] ?? 0));
  }
  return ranking;
}
