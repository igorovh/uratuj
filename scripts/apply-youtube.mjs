// Copies reviewed picks from a find-youtube.mjs report into data/raw: node scripts/apply-youtube.mjs <report.json>
// Takes entries marked "accept": true, plus every "auto" one with --auto. Run `npm run songs` afterwards.
import { readdir, readFile, writeFile } from "node:fs/promises";

const [reportPath, flag] = process.argv.slice(2);
if (!reportPath) throw new Error("usage: apply-youtube.mjs <report.json> [--auto]");
const report = JSON.parse(await readFile(reportPath, "utf8"));
const picks = new Map(
  report
    .filter((r) => r?.youtubeId && r.start !== null && (r.accept === true || (flag === "--auto" && r.status === "auto")))
    .map((r) => [r.id, r]),
);

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const RAW = new URL("../data/raw/", import.meta.url);
let applied = 0;
for (const file of (await readdir(RAW)).filter((f) => f.endsWith(".json"))) {
  const raw = JSON.parse(await readFile(new URL(file, RAW), "utf8"));
  let changed = false;
  for (const song of raw) {
    const pick = picks.get(`${song.year}-${slug(song.artist)}-${slug(song.title)}`);
    if (!pick) continue;
    song.youtubeId = pick.youtubeId;
    song.start = pick.start;
    changed = true;
    applied++;
  }
  if (changed) await writeFile(new URL(file, RAW), JSON.stringify(raw, null, 2) + "\n");
}
console.log(`${applied} of ${picks.size} picks written to data/raw`);
