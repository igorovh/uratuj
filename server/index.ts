import { Database } from "bun:sqlite";
import { join, normalize } from "node:path";
import songs from "../src/data/songs.json";
import { SHARE_CODE } from "../src/share";
import { sharedHtml, sharedImage } from "./share";
import { adminRoutes } from "./admin";
import { chatLog } from "./chatLog";

const PORT = Number(process.env.PORT ?? 3000);
const DIST = join(import.meta.dir, "..", "dist");
const DB_PATH = process.env.DB_PATH ?? join(import.meta.dir, "..", "data", "votes.sqlite");

const songYear = new Map(songs.map((s) => [s.id, s.year]));
const VOTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const db = new Database(DB_PATH, { create: true });
db.run("PRAGMA journal_mode = WAL");
db.run(`CREATE TABLE IF NOT EXISTS votes (
  voter TEXT NOT NULL,
  year INTEGER NOT NULL,
  song TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (voter, year)
)`);
db.run("CREATE INDEX IF NOT EXISTS votes_year_song ON votes (year, song)");
const upsertVote = db.prepare(
  `INSERT INTO votes (voter, year, song, updated_at) VALUES (?, ?, ?, ?)
   ON CONFLICT (voter, year) DO UPDATE SET song = excluded.song, updated_at = excluded.updated_at`,
);
const countVotes = db.prepare<{ year: number; song: string; n: number }, []>(
  "SELECT year, song, COUNT(*) AS n FROM votes GROUP BY year, song",
);
const saveVotes = db.transaction((voter: string, votes: { year: number; songId: string }[]) => {
  const now = Date.now();
  for (const v of votes) upsertVote.run(voter, v.year, v.songId, now);
});

type YearStats = { total: number; counts: Record<string, number> };
let statsCache: { at: number; years: Record<number, YearStats> } | null = null;

function stats() {
  if (statsCache && Date.now() - statsCache.at < 5000) return statsCache.years;
  const years: Record<number, YearStats> = {};
  for (const { year, song, n } of countVotes.all()) {
    const y = (years[year] ??= { total: 0, counts: {} });
    y.counts[song] = n;
    y.total += n;
  }
  statsCache = { at: Date.now(), years };
  return years;
}

// Rate limits live only in memory and key on a salted IP hash, so no IP ever reaches disk.
const SALT = crypto.randomUUID();
const buckets = new Map<string, { count: number; resetAt: number }>();
const votersPerIp = new Map<string, { voters: Set<string>; resetAt: number }>();

function hash(text: string) {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  return ++bucket.count > max;
}

function tooManyVoters(ipKey: string, voter: string) {
  const now = Date.now();
  let entry = votersPerIp.get(ipKey);
  if (!entry || entry.resetAt < now) {
    entry = { voters: new Set(), resetAt: now + 24 * 60 * 60 * 1000 };
    votersPerIp.set(ipKey, entry);
  }
  entry.voters.add(voter);
  // Households and schools share an IP; a script minting fresh IDs blows past this quickly.
  return entry.voters.size > 25;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  for (const [k, v] of votersPerIp) if (v.resetAt < now) votersPerIp.delete(k);
}, 60_000);

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function clientKey(req: Request, server: Bun.Server<unknown>) {
  // Behind Cloudflare, X-Real-IP from Traefik is a Cloudflare edge, so the visitor's IP comes from CF-Connecting-IP.
  const ip =
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    server.requestIP(req)?.address ??
    "unknown";
  return hash(SALT + ip);
}

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return new URL(origin).host === host;
}

async function handleVote(req: Request, server: Bun.Server<unknown>) {
  if (!sameOrigin(req)) return json({ error: "origin" }, 403);
  const ipKey = clientKey(req, server);
  if (limited(`vote:${ipKey}`, 60, 10 * 60 * 1000)) return json({ error: "rate" }, 429);

  const raw = await req.text();
  if (raw.length > 8192) return json({ error: "size" }, 413);
  let body: { voterId?: unknown; votes?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "json" }, 400);
  }

  const { voterId, votes } = body;
  if (typeof voterId !== "string" || !VOTER_ID.test(voterId)) return json({ error: "voter" }, 400);
  if (!Array.isArray(votes) || votes.length === 0 || votes.length > 60) return json({ error: "votes" }, 400);
  const valid = votes.every(
    (v) => v && typeof v.songId === "string" && Number.isInteger(v.year) && songYear.get(v.songId) === v.year,
  );
  if (!valid) return json({ error: "song" }, 400);

  const voter = hash(voterId);
  if (tooManyVoters(ipKey, voter)) return json({ error: "rate" }, 429);
  saveVotes(voter, votes);
  statsCache = null;
  return json({ ok: true, years: stats() });
}

// Kick's API refuses non-browsers that send a full browser User-Agent, but lets a bare one through.
const KICK_HEADERS = { "user-agent": "Mozilla/5.0", accept: "application/json" };
const KICK_SLUG = /^[a-z0-9_-]{2,25}$/;
// A chatroom ID never changes, so found channels keep for a week; misses only briefly, in case one is created.
const KICK_FOUND_MS = 7 * 24 * 60 * 60 * 1000;
const KICK_MISSING_MS = 10 * 60 * 1000;
// After Kick fails, wait before asking again instead of retrying on every request.
const KICK_RETRY_MS = 30 * 1000;
const PUSHER_KEY_MS = 30 * 60 * 1000;

db.run(`CREATE TABLE IF NOT EXISTS kick_channels (
  slug TEXT PRIMARY KEY,
  name TEXT,
  chatroom_id INTEGER,
  fetched_at INTEGER NOT NULL
)`);
const getKickChannel = db.prepare<{ name: string | null; chatroom_id: number | null; fetched_at: number }, [string]>(
  "SELECT name, chatroom_id, fetched_at FROM kick_channels WHERE slug = ?",
);
const putKickChannel = db.prepare(
  `INSERT INTO kick_channels (slug, name, chatroom_id, fetched_at) VALUES (?, ?, ?, ?)
   ON CONFLICT (slug) DO UPDATE SET name = excluded.name, chatroom_id = excluded.chatroom_id, fetched_at = excluded.fetched_at`,
);
const pruneKickChannels = db.prepare("DELETE FROM kick_channels WHERE fetched_at < ?");
// Old rows stay a while as a fallback for when Kick is down.
setInterval(() => pruneKickChannels.run(Date.now() - 30 * 24 * 60 * 60 * 1000), 60 * 60 * 1000);

/** null means Kick has no such channel. */
type KickChannel = { name: string; chatroomId: number } | null;

const kickLookups = new Map<string, Promise<KickChannel>>();
let kickDownUntil = 0;
let kickPusher: { at: number; key: string; cluster: string } | null = null;
let kickPusherLookup: Promise<{ key: string; cluster: string }> | null = null;

async function fetchPusherKey() {
  const res = await fetch("https://web.kick.com/api/v1/realtime/connection", {
    method: "POST",
    headers: { ...KICK_HEADERS, "content-type": "application/json" },
    body: JSON.stringify({
      client: { id: crypto.randomUUID(), type: "web" },
      capabilities: { accepted_providers: [{ provider: "pusher" }] },
    }),
  });
  if (!res.ok) throw new Error(`kick ${res.status}`);
  const data = (await res.json()) as {
    data?: { connections?: { provider: string; credentials: { app_key?: string; cluster?: string } }[] };
  };
  const pusher = data.data?.connections?.find((c) => c.provider === "pusher")?.credentials;
  if (!pusher?.app_key || !pusher.cluster) throw new Error("no pusher key");
  kickPusher = { at: Date.now(), key: pusher.app_key, cluster: pusher.cluster };
  return kickPusher;
}

// Kick rotates its Pusher key, so ask its realtime endpoint which one the web client gets now.
async function pusherKey() {
  const now = Date.now();
  if (kickPusher && (now - kickPusher.at < PUSHER_KEY_MS || now < kickDownUntil)) return kickPusher;
  if (now < kickDownUntil) throw new Error("kick down");
  kickPusherLookup ??= fetchPusherKey().finally(() => (kickPusherLookup = null));
  try {
    return await kickPusherLookup;
  } catch (error) {
    kickDownUntil = Date.now() + KICK_RETRY_MS;
    if (kickPusher) return kickPusher;
    throw error;
  }
}

async function fetchKickChannel(slug: string): Promise<KickChannel> {
  const res = await fetch(`https://kick.com/api/v2/channels/${slug}`, { headers: KICK_HEADERS });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`kick ${res.status}`);
  const channel = (await res.json()) as { slug: string; user?: { username?: string }; chatroom?: { id?: number } };
  return channel.chatroom?.id ? { name: channel.user?.username ?? channel.slug, chatroomId: channel.chatroom.id } : null;
}

async function kickChannel(slug: string, ipKey: string): Promise<KickChannel | "rate"> {
  const row = getKickChannel.get(slug);
  const cached: KickChannel | undefined = row
    ? row.chatroom_id
      ? { name: row.name ?? slug, chatroomId: row.chatroom_id }
      : null
    : undefined;
  if (row && Date.now() - row.fetched_at < (row.chatroom_id ? KICK_FOUND_MS : KICK_MISSING_MS)) return cached!;

  // Everyone asking for the same channel at once shares one request to Kick.
  let lookup = kickLookups.get(slug);
  if (!lookup) {
    if (Date.now() < kickDownUntil) {
      if (cached) return cached;
      throw new Error("kick down");
    }
    // The global cap keeps many IPs together from getting this server blocked by Kick.
    if (limited(`kick:${ipKey}`, 10, 60 * 1000) || limited("kick:all", 30, 60 * 1000)) return cached ?? "rate";
    lookup = fetchKickChannel(slug)
      .then((channel) => {
        putKickChannel.run(slug, channel?.name ?? null, channel?.chatroomId ?? null, Date.now());
        return channel;
      })
      .finally(() => kickLookups.delete(slug));
    kickLookups.set(slug, lookup);
  }
  try {
    return await lookup;
  } catch (error) {
    kickDownUntil = Date.now() + KICK_RETRY_MS;
    if (cached) return cached;
    throw error;
  }
}

// Browsers mark their own same-site fetches; other sites and plain scripts don't, unless they forge it.
function fromOurPage(req: Request) {
  return req.headers.get("sec-fetch-site") === "same-origin" || sameOrigin(req);
}

async function handleKickChannel(req: Request, srv: Bun.Server<unknown>) {
  if (!fromOurPage(req)) return json({ error: "origin" }, 403);
  const slug = decodeURIComponent(new URL(req.url).pathname.slice("/api/kick/channel/".length)).toLowerCase();
  if (!KICK_SLUG.test(slug)) return json({ error: "slug" }, 400);
  try {
    const channel = await kickChannel(slug, clientKey(req, srv));
    if (channel === "rate") return json({ error: "rate" }, 429);
    if (!channel) return json({ error: "missing" }, 404);
    const { key, cluster } = await pusherKey();
    return json({ ...channel, key, cluster });
  } catch {
    return json({ error: "upstream" }, 502);
  }
}

const SECURITY_HEADERS = {
  "content-security-policy": [
    "default-src 'self'",
    "script-src 'self' https://umami.igor.ovh",
    "img-src 'self' data: https://*.mzstatic.com",
    "media-src https://*.itunes.apple.com https://*.apple.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "connect-src 'self' https://umami.igor.ovh wss://irc-ws.chat.twitch.tv wss://*.pusher.com",
    "frame-ancestors 'none'",
  ].join("; "),
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

async function serveStatic(pathname: string) {
  const path = normalize(join(DIST, decodeURIComponent(pathname)));
  if (path.startsWith(DIST)) {
    const file = Bun.file(path);
    if (pathname !== "/" && (await file.exists())) {
      const immutable = pathname.startsWith("/assets/");
      return new Response(file, {
        headers: {
          ...SECURITY_HEADERS,
          "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=3600",
        },
      });
    }
  }
  return new Response(Bun.file(join(DIST, "index.html")), {
    headers: { ...SECURITY_HEADERS, "cache-control": "no-cache" },
  });
}

// Built images stay in memory; a link always maps to the same picture.
const images = new Map<string, Uint8Array<ArrayBuffer>>();

async function handleShareImage(req: Request, srv: Bun.Server<unknown>) {
  const code = new URL(req.url).pathname.slice("/og/k/".length).replace(/\.jpg$/, "");
  if (!SHARE_CODE.test(code)) return new Response("not found", { status: 404 });
  let image = images.get(code);
  if (!image) {
    if (limited(`og:${clientKey(req, srv)}`, 30, 60 * 1000)) return new Response("rate", { status: 429 });
    const built = await sharedImage(code);
    if (!built) return new Response("not found", { status: 404 });
    image = new Uint8Array(built);
    if (images.size >= 500) images.delete(images.keys().next().value!);
    images.set(code, image);
  }
  return new Response(image, {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800, immutable" },
  });
}

async function handleSharePage(req: Request) {
  const code = new URL(req.url).pathname.slice("/k/".length);
  const html = SHARE_CODE.test(code) ? sharedHtml(await Bun.file(join(DIST, "index.html")).text(), code) : null;
  if (!html) return serveStatic("/");
  return new Response(html, {
    headers: { ...SECURITY_HEADERS, "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}

const chat = chatLog({ db, clientKey, limited, sameOrigin });

const server = Bun.serve({
  port: PORT,
  routes: {
    "/api/health": new Response("ok"),
    "/api/stats": {
      GET: (req, srv) => {
        if (limited(`stats:${clientKey(req, srv)}`, 120, 60 * 1000)) return json({ error: "rate" }, 429);
        return json({ years: stats() });
      },
    },
    "/api/votes": { POST: handleVote },
    "/api/kick/channel/*": { GET: handleKickChannel },
    ...chat.routes,
    ...adminRoutes({ db, dist: DIST, clientKey, chatStats: chat.stats }),
    "/api/*": json({ error: "not found" }, 404),
    "/og/k/*": { GET: handleShareImage },
    "/k/*": { GET: handleSharePage },
  },
  fetch(req) {
    return serveStatic(new URL(req.url).pathname);
  },
});

console.log(`Listening on ${server.url}`);
