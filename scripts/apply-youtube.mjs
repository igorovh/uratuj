// Copies verdicts from the review page (data/youtube/review.json) into data/raw: node scripts/apply-youtube.mjs [--auto]
// "ok" sets youtubeId and start, "bad" removes them; --auto also takes unreviewed AUTO picks. Run `npm run songs` after.
import { readdir, readFile, writeFile } from "node:fs/promises";

const auto = process.argv.includes("--auto");
const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const review = await read("../data/youtube/review.json").catch(() => ({}));
const report = await read("../data/youtube/report.json");

const picks = new Map();
if (auto) for (const r of report) if (r.status === "auto" && r.youtubeId) picks.set(r.id, { youtubeId: r.youtubeId, start: r.start });
for (const [id, v] of Object.entries(review)) {
  if (v.verdict === "ok" && v.youtubeId) picks.set(id, { youtubeId: v.youtubeId, start: v.start ?? 0 });
  if (v.verdict === "bad") picks.set(id, null);
}
// The /check page: a confirmed video and start are kept, a wrong recording goes back to Apple.
const checks = await read("../data/youtube/check.json").catch(() => ({}));
for (const [id, c] of Object.entries(checks)) {
  if (c.song === "wrong") picks.set(id, null);
  else if (c.song === "ok" && c.youtubeId) picks.set(id, { youtubeId: c.youtubeId, start: c.start ?? 0 });
}

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const RAW = new URL("../data/raw/", import.meta.url);
let set = 0;
let removed = 0;
for (const file of (await readdir(RAW)).filter((f) => f.endsWith(".json"))) {
  const raw = JSON.parse(await readFile(new URL(file, RAW), "utf8"));
  let changed = false;
  for (const song of raw) {
    const id = `${song.year}-${slug(song.artist)}-${slug(song.title)}`;
    if (!picks.has(id)) continue;
    const pick = picks.get(id);
    if (pick) {
      song.youtubeId = pick.youtubeId;
      song.start = pick.start;
      set++;
    } else if (song.youtubeId && !song.itunesId) {
      // Without an Apple ID the song would go silent; it needs another video instead.
      console.log(`no Apple fallback, find another video: ${id}`);
      continue;
    } else if (song.youtubeId) {
      delete song.youtubeId;
      delete song.start;
      removed++;
    } else continue;
    changed = true;
  }
  if (changed) await writeFile(new URL(file, RAW), JSON.stringify(raw, null, 2) + "\n");
}
console.log(`data/raw: ${set} songs on YouTube set, ${removed} moved back to Apple`);
