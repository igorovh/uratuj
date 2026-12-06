// Writes src/data/share-v<N>.json: the song order per year that share links of version N point into.
// Run once when a new link version is introduced, then bump CURRENT in src/share.ts.
import { readFile, writeFile } from "node:fs/promises";

const version = Number(process.argv[2]);
if (!Number.isInteger(version) || version < 2) throw new Error("Usage: node scripts/freeze-share-order.mjs <version>");

const songs = JSON.parse(await readFile(new URL("../src/data/songs.json", import.meta.url), "utf8"));
const years = [...new Set(songs.map((s) => s.year))].sort((a, b) => a - b);
const order = years.map((year) => songs.filter((s) => s.year === year).map((s) => s.id));
await writeFile(new URL(`../src/data/share-v${version}.json`, import.meta.url), JSON.stringify(order) + "\n");
console.log(`share-v${version}.json: ${years.length} years, ${order.flat().length} songs`);
