// Local page for reviewing YouTube picks: bun scripts/review.ts, then open the printed URL.
// Every verdict is written to data/youtube/review.json at once; apply-youtube.mjs copies them into data/raw.
import { readdir } from "node:fs/promises";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const REPORT = join(ROOT, "data/youtube/report.json");
const REVIEW = join(ROOT, "data/youtube/review.json");
const RAW = join(ROOT, "data/raw");
const SONGS = join(ROOT, "src/data/songs.json");
// Answers from the /check page: is the start right, is it the right recording.
const CHECK = join(ROOT, "data/youtube/check.json");
const PORT = Number(process.env.PORT ?? 3025);

type Verdict = { verdict: "ok" | "bad" | "later"; youtubeId: string | null; start: number | null; note?: string; at: string };

async function readReview(): Promise<Record<string, Verdict>> {
  const file = Bun.file(REVIEW);
  return (await file.exists()) ? await file.json() : {};
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Songs already playing from YouTube in the game, keyed like the report.
async function inGame() {
  const found: Record<string, { youtubeId: string; start: number }> = {};
  for (const file of (await readdir(RAW)).filter((f) => f.endsWith(".json"))) {
    for (const s of await Bun.file(join(RAW, file)).json()) {
      if (s.youtubeId) found[`${s.year}-${slug(s.artist)}-${slug(s.title)}`] = { youtubeId: s.youtubeId, start: s.start ?? 0 };
    }
  }
  return found;
}

let saving = Promise.resolve();

const server = Bun.serve({
  port: PORT,
  routes: {
    "/": new Response(Bun.file(join(import.meta.dir, "review.html"))),
    "/data": {
      GET: async () => Response.json({ report: await Bun.file(REPORT).json(), review: await readReview(), game: await inGame() }),
    },
    "/check": new Response(Bun.file(join(import.meta.dir, "check.html"))),
    "/check/data": {
      // ?mode=fix lists the songs still on Apple, with the script's suggestion if it had one.
      GET: async (req) => {
        const fix = new URL(req.url).searchParams.get("mode") === "fix";
        const report = new Map((await Bun.file(REPORT).json()).map((r: { id: string }) => [r.id, r]));
        type Song = { id: string; year: number; artist: string; title: string; youtube?: { id: string; start: number } };
        const songs = (await Bun.file(SONGS).json())
          .filter((s: Song) => Boolean(s.youtube) !== fix)
          .map((s: Song) => {
            const r = report.get(s.id) ?? {};
            const id = s.youtube?.id ?? r.youtubeId ?? null;
            const video = r.video?.id === id ? r.video : null;
            return {
              id: s.id, year: s.year, artist: s.artist, title: s.title, youtubeId: id, start: s.youtube?.start ?? r.start ?? null,
              legal: r.legal ?? (video?.official ? "official" : "fan"), legalNote: r.legalNote ?? "", startHow: r.startHow ?? "",
              videoTitle: video?.title ?? "", channel: video?.channel ?? "", duration: video?.duration ?? null,
              reasons: fix ? (r.reasons ?? []) : [],
              alternatives: fix ? [r.video, ...(r.alternatives ?? [])].filter(Boolean).map((a: { id: string; title: string; channel: string; duration: number; official: string | null }) => ({ id: a.id, title: a.title, channel: a.channel, duration: a.duration, official: a.official })) : [],
            };
          });
        const file = Bun.file(CHECK);
        return Response.json({ songs, checks: (await file.exists()) ? await file.json() : {} });
      },
    },
    "/check/save": {
      POST: async (req) => {
        const record = await req.json();
        saving = saving.then(async () => {
          const file = Bun.file(CHECK);
          const checks = (await file.exists()) ? await file.json() : {};
          checks[record.id] = { ...record, at: new Date().toISOString() };
          await Bun.write(CHECK, JSON.stringify(checks, null, 1) + "\n");
        });
        await saving;
        return Response.json({ ok: true });
      },
    },
    "/verdict": {
      POST: async (req) => {
        const { id, verdict, youtubeId, start, note } = await req.json();
        // Writes run one after another, so quick clicks don't overwrite each other.
        saving = saving.then(async () => {
          const review = await readReview();
          if (verdict) review[id] = { verdict, youtubeId, start, ...(note ? { note } : {}), at: new Date().toISOString() };
          else delete review[id];
          const sorted = Object.fromEntries(Object.entries(review).sort(([a], [b]) => a.localeCompare(b)));
          await Bun.write(REVIEW, JSON.stringify(sorted, null, 1) + "\n");
        });
        await saving;
        return Response.json({ ok: true });
      },
    },
  },
});

console.log(`Review at ${server.url}, quick check of the songs in the game at ${server.url}check`);
