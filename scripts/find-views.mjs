// Writes data/youtube/views.json: views of the most watched recording of every song, the tie-breaker for `npm run rank`.
// Needs yt-dlp on PATH. Songs that already have views are skipped; pass --all to look everything up again.
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const OUT = new URL("../data/youtube/views.json", import.meta.url);
const WORKERS = 5;
const MAX_SECONDS = 15 * 60;
const NOT_ORIGINAL =
  /\b(cover|karaoke|remix|bootleg|nightcore|slowed|sped up|reakcja|reaction|instrumental|podklad|chwyty|the voice|must be the music|mam talent|idol|x factor|twoja twarz|szansa na sukces|jaka to melodia|parodia|skladanka|mix)\b/;

const norm = (s) =>
  (s ?? "")
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function matcher(song) {
  const title = norm(song.title.replace(/\(.*?\)/g, "")) || norm(song.title);
  const artist = norm(song.artist);
  const names = artist.split(" ").filter((w) => w.length > 2 && w !== "feat");
  return (video) => {
    const name = ` ${norm(video.title)} `;
    const who = `${name}${norm(video.channel)} `;
    if (!name.includes(` ${title} `) || !(names.length ? names : [artist]).some((w) => who.includes(` ${w} `))) return false;
    // A song may itself have "mix" or "remix" in its name.
    return !NOT_ORIGINAL.test(name.replace(title, "")) && (video.duration ?? 0) <= MAX_SECONDS;
  };
}

async function search(song, extra = "") {
  const { stdout } = await run(
    "yt-dlp",
    ["--no-update", "--flat-playlist", "-J", `ytsearch15:${song.artist} ${song.title}${extra}`],
    { env: { ...process.env, PYTHONIOENCODING: "utf-8" }, maxBuffer: 32 << 20 },
  );
  return JSON.parse(stdout).entries ?? [];
}

function mostWatched(song, videos) {
  const isSong = matcher(song);
  // The video the game plays was checked by hand, so it counts whatever its title says.
  const counts = videos.filter((v) => v.id === song.youtube?.id || isSong(v)).map((v) => v.view_count ?? v.views ?? 0);
  return Math.max(0, ...counts) || null;
}

const read = async (url) => JSON.parse(await readFile(url, "utf8"));
const songs = await read(new URL("../src/data/songs.json", import.meta.url));
const views = process.argv.includes("--all") ? {} : await read(OUT).catch(() => ({}));
const report = new Map((await read(new URL("../data/youtube/report.json", import.meta.url))).map((r) => [r.id, r]));
const queue = songs.filter((s) => !views[s.id]);
const save = () =>
  writeFile(OUT, JSON.stringify(Object.fromEntries(songs.filter((s) => s.id in views).map((s) => [s.id, views[s.id]])), null, 1) + "\n");

let done = 0;
const failed = [];
const work = async () => {
  for (let song = queue.shift(); song; song = queue.shift()) {
    try {
      // YouTube now and then answers with nothing, and always does for words it filters, like "XXX".
      let videos = await search(song);
      for (let i = 0; i < 3 && !videos.some((v) => v.view_count); i++) videos = await search(song, " official video");
      views[song.id] = mostWatched(song, videos);
    } catch (error) {
      failed.push(song.id);
      console.error(`${song.id}: ${error.message.split("\n").slice(0, 2).join(" ")}`);
    }
    if (++done % 25 === 0) {
      console.log(`${done} done, ${queue.length} left`);
      await save();
    }
  }
};
await Promise.all(Array.from({ length: WORKERS }, work));
// The report from find-youtube.mjs covers recordings this search happened to miss.
for (const song of songs) {
  const r = report.get(song.id);
  const known = r ? mostWatched(song, [r.video, ...(r.alternatives ?? [])].filter(Boolean)) : null;
  views[song.id] = Math.max(views[song.id] ?? 0, known ?? 0) || null;
}
await save();
const missing = songs.filter((s) => views[s.id] === null).map((s) => s.id);
console.log(`views.json: ${Object.keys(views).length} songs, ${failed.length} failed, without views: ${missing.join(", ") || "none"}`);
