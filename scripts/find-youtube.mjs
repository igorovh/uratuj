// Suggests a YouTube video and a chorus start for songs, for review: node scripts/find-youtube.mjs <out-dir> all|<song-id>...
// Needs yt-dlp on PATH for search; lyrics come from LRCLIB. Writes report.json and report.md, never data/raw.
import { execFile } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const [outDir, ...ids] = process.argv.slice(2);
if (!outDir || !ids.length) throw new Error("usage: find-youtube.mjs <out-dir> <song-id>...");

const CLIP = 30;
const LEAD = 2;
const UA = "uratuj-song-finder (https://uratuj.igor.ovh)";
// Channels that publish label-owned recordings of Polish music.
const LABELS = [
  "polskie nagrania", "warner music poland", "universal music polska", "sony music poland", "kayax", "my music",
  "mtj wytwornia muzyczna", "agencja muzyczna polskiego radia", "polskie radio", "magic records", "tonpress",
  "4ever music", "prosto", "step records", "qqryq productions", "sbm label", "e music", "fonografika", "pomaton emi",
  "s p records", "embargo nagrania", "asfalt records", "mystic production", "def jam poland", "ssg music",
];
const BAD = /\b(live|koncert|na zywo|cover|remix|karaoke|tekst|lyrics|sopot|opole|festiwal|jarocin|reakcja|reaction|instrumental|podklad|slowed|sped|nightcore|version|wersja|dj|bootleg|chwyty|akustycznie|unplugged|mtv|trojce|tvp)\b/;

const norm = (s) =>
  s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const songs = JSON.parse(await readFile(new URL("../src/data/songs.json", import.meta.url), "utf8"));
const picked = ids[0] === "all" ? songs : ids.map((id) => songs.find((s) => s.id === id) ?? { id, missing: true });
const WORKERS = 4;

async function apple(trackIds) {
  const found = new Map();
  for (let i = 0; i < trackIds.length; i += 150) {
    const res = await fetch(`https://itunes.apple.com/lookup?country=pl&id=${trackIds.slice(i, i + 150).join(",")}`);
    for (const t of (await res.json()).results) found.set(t.trackId, t);
  }
  return found;
}

async function lyrics(song) {
  const q = new URLSearchParams({ artist_name: song.artist, track_name: song.title });
  const res = await fetch(`https://lrclib.net/api/search?${q}`, { headers: { "user-agent": UA } });
  return res.ok ? await res.json() : [];
}

// Two queries: the plain one finds videos, the "audio" one surfaces "- Topic" uploads that match album timing.
async function search(song) {
  const seen = new Map();
  for (const query of [`ytsearch12:${song.artist} ${song.title}`, `ytsearch6:${song.artist} ${song.title} audio`]) {
    const { stdout } = await run("yt-dlp", ["--no-update", "--flat-playlist", "-J", query], {
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      maxBuffer: 32 << 20,
    });
    for (const v of JSON.parse(stdout).entries ?? []) if (!seen.has(v.id)) seen.set(v.id, v);
  }
  return [...seen.values()];
}

// oEmbed answers 401 for videos whose owner disabled embedding; region blocks only show up in the player.
async function oembed(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
  return res.status === 200 ? await res.json() : null;
}

// YouTube's "most replayed" graph; viewers jump to the chorus, so the hill around the peak marks it.
async function heat(id) {
  const { stdout } = await run("yt-dlp", ["--no-update", "--skip-download", "-J", `https://www.youtube.com/watch?v=${id}`], {
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    maxBuffer: 64 << 20,
  }).catch(() => ({ stdout: "{}" }));
  const info = JSON.parse(stdout);
  // The opening always peaks, since every view starts there and many skip the intro.
  const map = (info.heatmap ?? []).filter((h) => h.start_time >= Math.max(10, (info.duration ?? 0) * 0.12));
  if (!map.length) return { ageLimit: info.age_limit ?? 0, peak: null };
  const top = map.reduce((a, b) => (b.value > a.value ? b : a));
  let i = map.indexOf(top);
  while (i > 0 && map[i - 1].value >= top.value * 0.8) i--;
  return { ageLimit: info.age_limit ?? 0, peak: Math.round(map[i].start_time) };
}

const compact = (s) => norm(s).replace(/ /g, "");
const LABEL_KEYS = LABELS.map(compact);

function officialness(song, channel) {
  const c = compact(channel);
  // "Sentino i BNP" is on Sentino's channel; fan clubs carry the name too.
  const lead = compact(norm(song.artist).split(/ (?:i|feat|ft|x) /)[0]);
  if (!c || /fan|tribute|cover|^fc/.test(c)) return null;
  if (c.endsWith("topic") && c.startsWith(lead)) return "artist";
  if (lead.length >= 3 && c.includes(lead)) return "artist";
  if (LABEL_KEYS.some((l) => c.startsWith(l))) return "label";
  if (c.endsWith("topic")) return "topic";
  return null;
}

function score(song, v, refDuration) {
  const title = norm(v.title ?? "");
  const channel = v.channel ?? v.uploader ?? "";
  const artist = norm(song.artist);
  const words = norm(song.title).split(" ");
  if (!words.every((w) => title.includes(w))) return null;
  const notes = [];
  let points = 3;
  const extra = title.replace(new RegExp(`\\b(${[...words, ...artist.split(" ")].join("|")})\\b`, "g"), " ");
  const official = officialness(song, channel);
  if (title.includes(artist) || official === "artist") points += 2;
  if (official === "artist" || official === "label") points += 3;
  if (official === "topic") points += 1;
  if (BAD.test(extra)) {
    points -= 6;
    notes.push("live/cover?");
  }
  const years = [...extra.matchAll(/\b(19[5-9]\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
  if (years.some((y) => Math.abs(y - song.year) > 1)) {
    points -= 3;
    notes.push(`year ${years.join(",")}`);
  }
  if (refDuration && v.duration) {
    const delta = Math.abs(v.duration - refDuration);
    if (delta <= 5) points += 3;
    else if (delta <= 15) points += 1;
    else if (delta > 40) points -= 2;
  }
  points += Math.log10((v.view_count ?? 0) + 1) / 2;
  return { id: v.id, title: v.title, channel, duration: v.duration, views: v.view_count, official, points, notes };
}

// The chorus is the earliest block of lines that comes back about as often as the most repeated one.
// Only the first half counts, since outros loop a line or two many times.
function chorus(lrc, duration) {
  const lines = [];
  for (const raw of lrc.split("\n")) {
    const m = raw.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    const text = m && norm(m[3]);
    if (text) lines.push({ t: Number(m[1]) * 60 + Number(m[2]), text, raw: m[3].trim() });
  }
  const blocks = [];
  for (let i = 0; i < lines.length && lines[i].t <= duration / 2; i++) {
    let points = 0;
    let longest = 0;
    let repeats = 1;
    for (let j = i + 1; j < lines.length; j++) {
      let k = 0;
      while (i + k < j && j + k < lines.length && lines[i + k].text === lines[j + k].text) k++;
      if (k < 2) continue;
      points += k;
      repeats++;
      longest = Math.max(longest, k);
    }
    if (points) blocks.push({ points, line: lines[i], longest, repeats });
  }
  const top = Math.max(0, ...blocks.map((b) => b.points));
  const best = blocks.find((b) => b.points >= top * 0.6);
  if (!best) return null;
  return { t: best.line.t, line: best.line.raw, lines: best.longest, repeats: best.repeats };
}

const appleById = await apple(picked.map((s) => s.itunesId).filter(Boolean));
async function find(song) {
  if (song.missing) return { id: song.id, status: "missing" };
  const a = appleById.get(song.itunesId);
  const lrc = await lyrics(song);
  const synced = lrc.filter((l) => l.syncedLyrics);
  const durations = lrc.map((l) => l.duration).sort((x, y) => x - y);
  const appleSec = a ? Math.round(a.trackTimeMillis / 1000) : null;
  const ref = durations.length ? durations[Math.floor(durations.length / 2)] : appleSec;

  const results = (await search(song)).filter((v) => score(song, v, ref));
  // Flat search results sometimes leave out the channel; oEmbed names it.
  for (const v of results) if (!v.channel && !v.uploader) v.channel = (await oembed(v.id))?.author_name;
  const candidates = results.map((v) => score(song, v, ref)).sort((x, y) => y.points - x.points);
  let video = null;
  for (const c of candidates.slice(0, 4)) {
    if (await oembed(c.id)) {
      video = c;
      break;
    }
    c.notes.push("no embed");
  }

  const reasons = [];
  let start = null;
  let hook = null;
  let lyricsDelta = null;
  let replay = null;
  if (!video) reasons.push("no video");
  else {
    const clamp = (t) => Math.max(0, Math.min(Math.floor(t - LEAD), Math.floor(video.duration - CLIP)));
    if (!video.official) reasons.push("unofficial channel");
    if (video.notes.length) reasons.push(...video.notes);
    replay = await heat(video.id);
    // Age-restricted videos don't play in embeds.
    if (replay.ageLimit) reasons.push("age-restricted");
    const match = synced.sort((x, y) => Math.abs(x.duration - video.duration) - Math.abs(y.duration - video.duration))[0];
    if (!match) reasons.push("no synced lyrics");
    else {
      lyricsDelta = Math.round(video.duration - match.duration);
      hook = chorus(match.syncedLyrics, match.duration);
      if (!hook) reasons.push("no repeated block");
      else if (Math.abs(lyricsDelta) > 3) reasons.push(`lyrics timing off by ${lyricsDelta}s`);
      else start = clamp(hook.t);
    }
    if (start === null && replay.peak !== null) {
      start = clamp(replay.peak);
      reasons.push("start from replay peak");
    }
  }
  return {
    id: song.id,
    artist: song.artist,
    title: song.title,
    year: song.year,
    status: video && start !== null && !reasons.length ? "auto" : "check",
    reasons,
    apple: a && { track: a.trackName, album: a.collectionName, released: a.releaseDate?.slice(0, 10), seconds: appleSec },
    lyricsDurations: durations,
    youtubeId: video?.id ?? null,
    start,
    hook,
    lyricsDelta,
    replayPeak: replay?.peak ?? null,
    // Lyrics and replays agreeing within 15 s is a good sign the clip holds the chorus.
    agrees: hook && replay?.peak != null ? Math.abs(hook.t - replay.peak) <= 15 : null,
    video,
    alternatives: candidates.filter((c) => c !== video).slice(0, 3),
  };
}

await mkdir(outDir, { recursive: true });
const report = new Array(picked.length);
let next = 0;
async function worker() {
  while (next < picked.length) {
    const i = next++;
    const song = picked[i];
    try {
      report[i] = await find(song);
    } catch (e) {
      report[i] = { id: song.id, status: "error", reasons: [String(e).slice(0, 200)] };
    }
    const r = report[i];
    console.log(`${String(i + 1).padStart(4)} ${r.status.padEnd(5)} ${song.id} ${r.youtubeId ?? "-"} ${r.start ?? "-"} ${r.reasons?.join("; ") ?? ""}`);
    // Saved as it goes, so a long run that dies still leaves its results.
    if (i % 20 === 0) await writeFile(`${outDir}/report.json`, JSON.stringify(report.filter(Boolean), null, 1) + "\n");
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 1) + "\n");
const md = [
  "| status | song | Apple | YouTube | start | chorus line | replay peak | why |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...report.map((r) =>
    [
      r.status,
      `${r.year} ${r.artist} – ${r.title}`,
      r.apple ? `${r.apple.track} (${r.apple.album}, ${r.apple.released?.slice(0, 4)})` : "-",
      r.video ? `[${r.video.title}](https://youtu.be/${r.youtubeId}?t=${r.start ?? 0}) ${r.video.channel}, ${r.video.duration}s` : "-",
      r.start ?? "-",
      r.hook ? `${r.hook.line} (${Math.round(r.hook.t)}s, ${r.hook.lines}×${r.hook.repeats})` : "-",
      r.replayPeak === null ? "-" : `${r.replayPeak}s${r.agrees === false ? " (differs)" : ""}`,
      r.reasons?.join("; ") ?? "",
    ]
      .map((c) => String(c).replace(/\|/g, "/"))
      .join(" | "),
  ).map((row) => `| ${row} |`),
];
await writeFile(`${outDir}/report.md`, md.join("\n") + "\n");
const auto = report.filter((r) => r.status === "auto").length;
const found = report.filter((r) => r.youtubeId).length;
const agree = report.filter((r) => r.agrees).length;
const compared = report.filter((r) => r.agrees !== null).length;
console.log(`${report.length} songs: ${found} with a video, ${auto} fully automatic, replays agree ${agree}/${compared}`);
