// Refresh the fallback for static mirrors and sessions without a working stats API.
import { rankSongs } from "../src/ranking";
import type { StatsResponse } from "../src/voteStats";
import views from "../data/youtube/views.json";

const url = process.env.STATS_URL ?? "https://uratuj.igor.ovh/api/stats";
const res = await fetch(url);
if (!res.ok) throw new Error(`${url}: HTTP ${res.status}, ranking.json left as it was`);
const { years } = (await res.json()) as StatsResponse;
if (!years || !Object.keys(years).length) throw new Error("no votes in the stats, ranking.json left as it was");

const ranking = rankSongs(years);
await Bun.write(new URL("../src/data/ranking.json", import.meta.url), JSON.stringify(ranking, null, 1) + "\n");
const ids = Object.values(ranking).flat();
console.log(`ranking.json: ${Object.keys(ranking).length} years, ${ids.length} songs`);
const unknown = ids.filter((id) => !(views as Record<string, number | null>)[id]);
if (unknown.length) console.log(`no views, so last among equal votes: ${unknown.join(", ")}`);
