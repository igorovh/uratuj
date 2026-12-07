import type { Database } from "bun:sqlite";
import { gzipSync } from "node:zlib";
import { killed } from "./kill";

// Votes wait in memory and land in one transaction per tick, so a burst costs one fsync instead of thousands.
const FLUSH_MS = 250;
// Past this backlog the disk is not keeping up: refuse new votes instead of growing memory.
const MAX_QUEUE = 50_000;
// Each chunk blocks the event loop, so a big backlog is written in slices with requests served in between.
const MAX_BATCH = 500;
const STATS_MS = 5_000;

type Vote = { voter: Uint8Array; year: number; song: string };
type YearStats = { total: number; counts: Record<string, number> };

let db: Database;
let queue: Vote[] = [];
let flushTimer: Timer | null = null;
const tallies = new Map<number, Map<string, number>>();
let dirty = true;
let statsBody = { plain: new Uint8Array(), gzip: new Uint8Array() };

export function openVotes(database: Database) {
  db = database;
  db.run("PRAGMA synchronous = NORMAL");
  db.run("PRAGMA cache_size = -65536");
  // Only this process writes, so a lock means a backup or CLI is busy; fail fast and retry the batch.
  db.run("PRAGMA busy_timeout = 100");
  db.run(`CREATE TABLE IF NOT EXISTS ballots (
    voter BLOB NOT NULL,
    year INTEGER NOT NULL,
    song TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (voter, year)
  ) WITHOUT ROWID`);
  db.run(`CREATE TABLE IF NOT EXISTS tallies (
    year INTEGER NOT NULL,
    song TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (year, song)
  ) WITHOUT ROWID`);
  migrateLegacy();
  for (const { year, song, n } of db.query<{ year: number; song: string; n: number }, []>("SELECT * FROM tallies").all()) {
    yearMap(year).set(song, n);
  }
  rebuildStats();
  setInterval(rebuildStats, STATS_MS);
}

// The old `votes` table kept hex voter hashes and was counted with GROUP BY on every read.
function migrateLegacy() {
  const legacy = db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'votes'").get();
  if (!legacy) return;
  const started = Date.now();
  // A copy to roll back to: the old server only knows the `votes` table.
  const file = db.query<{ file: string }, []>("SELECT file FROM pragma_database_list WHERE name = 'main'").get()?.file;
  if (file) db.run("VACUUM INTO ?", [file.replace(/\.sqlite$/, "") + "-before-ballots.sqlite"]);
  db.transaction(() => {
    const insert = db.prepare("INSERT OR REPLACE INTO ballots (voter, year, song, updated_at) VALUES (?, ?, ?, ?)");
    for (const row of db.query<{ voter: string; year: number; song: string; updated_at: number }, []>("SELECT * FROM votes").iterate()) {
      insert.run(Buffer.from(row.voter.slice(0, 32), "hex"), row.year, row.song, row.updated_at);
    }
    db.run("DELETE FROM tallies");
    db.run("INSERT INTO tallies (year, song, n) SELECT year, song, COUNT(*) FROM ballots GROUP BY year, song");
    db.run("ALTER TABLE votes RENAME TO votes_legacy");
  })();
  console.log(`Migrated votes to ballots in ${Date.now() - started} ms; votes_legacy can be dropped.`);
}

function yearMap(year: number) {
  let map = tallies.get(year);
  if (!map) tallies.set(year, (map = new Map()));
  return map;
}

function rebuildStats() {
  if (!dirty) return;
  dirty = false;
  const years: Record<number, YearStats> = {};
  for (const [year, songs] of tallies) {
    const y: YearStats = (years[year] = { total: 0, counts: {} });
    for (const [song, n] of songs) {
      if (n <= 0) continue;
      y.counts[song] = n;
      y.total += n;
    }
  }
  const plain = new TextEncoder().encode(JSON.stringify({ years }));
  statsBody = { plain, gzip: gzipSync(plain) };
}

const statsHeaders = {
  "content-type": "application/json;charset=utf-8",
  // Shares may lag a minute; Cloudflare keeps serving a stale copy when this server is slow or down.
  "cache-control": "public, max-age=30, s-maxage=30, stale-while-revalidate=120, stale-if-error=86400",
  vary: "accept-encoding",
};

export function statsResponse(req: Request) {
  if (killed("stats")) {
    return Response.json({ error: "off" }, { status: 503, headers: { "cache-control": "public, max-age=60", "retry-after": "300" } });
  }
  const gzip = /\bgzip\b/.test(req.headers.get("accept-encoding") ?? "");
  return new Response(gzip ? statsBody.gzip : statsBody.plain, {
    headers: gzip ? { ...statsHeaders, "content-encoding": "gzip" } : statsHeaders,
  });
}

/** False when votes are switched off or the backlog is full; the caller answers 503. */
export function queueVotes(voterHash: string, votes: { year: number; songId: string }[]) {
  if (killed("votes") || queue.length + votes.length > MAX_QUEUE) return false;
  const voter = Buffer.from(voterHash.slice(0, 32), "hex");
  for (const v of votes) queue.push({ voter, year: v.year, song: v.songId });
  flushTimer ??= setTimeout(flush, FLUSH_MS);
  return true;
}

let statements: ReturnType<typeof prepare> | null = null;
function prepare() {
  return {
    old: db.prepare<{ song: string }, [Uint8Array, number]>("SELECT song FROM ballots WHERE voter = ? AND year = ?"),
    upsert: db.prepare(
      `INSERT INTO ballots (voter, year, song, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (voter, year) DO UPDATE SET song = excluded.song, updated_at = excluded.updated_at`,
    ),
    tally: db.prepare(
      "INSERT INTO tallies (year, song, n) VALUES (?, ?, ?) ON CONFLICT (year, song) DO UPDATE SET n = n + excluded.n",
    ),
  };
}

function flush() {
  flushTimer = null;
  const batch = queue.splice(0, MAX_BATCH);
  if (batch.length === 0) return;
  statements ??= prepare();
  const { old, upsert, tally } = statements;
  const delta = new Map<string, { year: number; song: string; n: number }>();
  const bump = (year: number, song: string, n: number) => {
    const key = `${year}:${song}`;
    const d = delta.get(key) ?? delta.set(key, { year, song, n: 0 }).get(key)!;
    d.n += n;
  };
  try {
    db.transaction(() => {
      const now = Date.now();
      for (const v of batch) {
        const previous = old.get(v.voter, v.year)?.song;
        if (previous === v.song) continue;
        upsert.run(v.voter, v.year, v.song, now);
        if (previous) bump(v.year, previous, -1);
        bump(v.year, v.song, 1);
      }
      for (const d of delta.values()) if (d.n !== 0) tally.run(d.year, d.song, d.n);
    })();
  } catch (error) {
    // Locked or full disk: retry once there is room, otherwise these votes are lost and only the shares suffer.
    console.error("vote flush failed:", (error as Error).message);
    if (queue.length + batch.length <= MAX_QUEUE) queue = batch.concat(queue);
    flushTimer ??= setTimeout(flush, FLUSH_MS * 8);
    return;
  }
  for (const d of delta.values()) {
    const songs = yearMap(d.year);
    songs.set(d.song, (songs.get(d.song) ?? 0) + d.n);
  }
  dirty = true;
  if (queue.length) flushTimer ??= setTimeout(flush, queue.length >= MAX_BATCH ? 1 : FLUSH_MS);
}

/** Writes what is still queued, e.g. on shutdown. */
export function flushVotes() {
  if (flushTimer) clearTimeout(flushTimer);
  flush();
}
