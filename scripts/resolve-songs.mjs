// Reads data/raw/*.json, fills in cover art and preview URLs from the iTunes API, writes src/data/songs.json.
// A raw song may add youtubeId and start (seconds) to play 30 s of a YouTube video instead.
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const RAW_DIR = process.argv[2]
  ? pathToFileURL(`${process.argv[2].replace(/[\\/]$/, "")}/`)
  : new URL("../data/raw/", import.meta.url);
const OUT = new URL("../src/data/songs.json", import.meta.url);

const raw = [];
for (const file of (await readdir(RAW_DIR)).filter((f) => f.endsWith(".json")).sort()) {
  raw.push(...JSON.parse(await readFile(new URL(file, RAW_DIR), "utf8")));
}

async function itunes(path) {
  for (let attempt = 0; attempt < 7; attempt++) {
    const res = await fetch(`https://itunes.apple.com/${path}`);
    if (res.ok) return (await res.json()).results;
    // The API rate-limits bursts with 403/429 for up to a minute.
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  throw new Error(`iTunes request failed: ${path}`);
}

const byId = new Map();
const ids = raw.map((s) => s.itunesId).filter(Boolean);
for (let i = 0; i < ids.length; i += 150) {
  const results = await itunes(`lookup?country=pl&id=${ids.slice(i, i + 150).join(",")}`);
  for (const r of results) byId.set(r.trackId, r);
}

const songs = [];
const missing = [];
for (const s of raw) {
  let hit = byId.get(s.itunesId);
  // A YouTube song without an Apple ID isn't on Apple; a search there finds live takes or other artists.
  if (!hit?.previewUrl && !s.youtubeId) {
    const results = await itunes(
      `search?country=pl&entity=song&limit=5&term=${encodeURIComponent(`${s.artist} ${s.title}`)}`,
    );
    hit = results.find((r) => r.previewUrl);
  }
  if (!hit && !s.youtubeId) missing.push(`${s.year} ${s.artist} - ${s.title}`);
  songs.push({
    id: `${s.year}-${slug(s.artist)}-${slug(s.title)}`,
    year: s.year,
    artist: s.artist,
    title: s.title,
    itunesId: hit?.trackId ?? null,
    // YouTube songs missing from Apple show the video thumbnail; mqdefault is 16:9 without letterbox bars.
    art: hit?.artworkUrl100?.replace("100x100bb", "600x600bb") ?? (s.youtubeId ? `https://i.ytimg.com/vi/${s.youtubeId}/mqdefault.jpg` : null),
    preview: hit?.previewUrl ?? null,
    // Reviewed picks from find-youtube.mjs; the Apple preview stays as the fallback.
    ...(s.youtubeId && { source: "youtube", youtube: { id: s.youtubeId, start: s.start ?? 0 } }),
  });
}

function slug(text) {
  return text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

songs.sort((a, b) => a.year - b.year);
await mkdir(new URL("./", OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(songs, null, 1) + "\n");
console.log(`${songs.length} songs, ${new Set(songs.map((s) => s.year)).size} years`);
if (missing.length) console.log(`No iTunes match:\n  ${missing.join("\n  ")}`);
