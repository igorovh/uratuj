// Writes src/data/ranking.json: every year's songs from the most to the least saved, for the top 5 / 10 / 15 versions.
// Players' votes come first; equal votes (or none) are settled by YouTube views from `npm run views`.
import { readFile, writeFile } from "node:fs/promises";

const STATS_URL = process.env.STATS_URL ?? "https://uratuj.igor.ovh/api/stats";

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const songs = await read("../src/data/songs.json");
const views = await read("../data/youtube/views.json");

const res = await fetch(STATS_URL);
if (!res.ok) throw new Error(`${STATS_URL}: HTTP ${res.status}, ranking.json left as it was`);
const { years: stats } = await res.json();
if (!stats || !Object.keys(stats).length) throw new Error("no votes in the stats, ranking.json left as it was");

const ranking = {};
for (const year of [...new Set(songs.map((s) => s.year))].sort((a, b) => a - b)) {
  const votes = (song) => stats[year]?.counts[song.id] ?? 0;
  ranking[year] = songs
    .filter((s) => s.year === year)
    .sort((a, b) => votes(b) - votes(a) || (views[b.id] ?? 0) - (views[a.id] ?? 0))
    .map((s) => s.id);
}
await writeFile(new URL("../src/data/ranking.json", import.meta.url), JSON.stringify(ranking, null, 1) + "\n");

const unknown = songs.filter((s) => !views[s.id]).map((s) => s.id);
console.log(`ranking.json: ${Object.keys(ranking).length} years, ${songs.length} songs`);
if (unknown.length) console.log(`no views, so last among equal votes: ${unknown.join(", ")}`);
