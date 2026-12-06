import type { Database } from "bun:sqlite";

type Deps = {
  db: Database;
  clientKey: (req: Request, server: Bun.Server<unknown>) => string;
  limited: (key: string, max: number, windowMs: number) => boolean;
  sameOrigin: (req: Request) => boolean;
};

const PATTERNS: Record<string, RegExp> = { twitch: /^[a-z0-9_]{3,25}$/, kick: /^[a-z0-9_-]{2,25}$/ };
const KEEP_MS = 365 * 24 * 60 * 60 * 1000;
// A refresh or a quick reconnect from the same stream counts once.
const REPEAT_MS = 10 * 60 * 1000;

export type ChatConnect = { platform: string; channel: string; at: number };

export function chatLog({ db, clientKey, limited, sameOrigin }: Deps) {
  db.run(`CREATE TABLE IF NOT EXISTS chat_connects (
    platform TEXT NOT NULL,
    channel TEXT NOT NULL,
    at INTEGER NOT NULL
  )`);
  db.run("CREATE INDEX IF NOT EXISTS chat_connects_channel ON chat_connects (platform, channel, at)");
  db.run("CREATE INDEX IF NOT EXISTS chat_connects_at ON chat_connects (at)");
  const recentFor = db.prepare<{ n: number }, [string, string, number]>(
    "SELECT COUNT(*) AS n FROM chat_connects WHERE platform = ? AND channel = ? AND at >= ?",
  );
  const insert = db.prepare("INSERT INTO chat_connects (platform, channel, at) VALUES (?, ?, ?)");
  const prune = db.prepare("DELETE FROM chat_connects WHERE at < ?");
  setInterval(() => prune.run(Date.now() - KEEP_MS), 60 * 60 * 1000);

  const latest = db.prepare<ChatConnect, []>(
    "SELECT platform, channel, at FROM chat_connects ORDER BY at DESC LIMIT 100",
  );
  const byChannel = db.prepare<ChatConnect & { n: number; first: number }, []>(
    `SELECT platform, channel, COUNT(*) AS n, MIN(at) AS first, MAX(at) AS at
     FROM chat_connects GROUP BY platform, channel ORDER BY at DESC LIMIT 200`,
  );

  async function handle(req: Request, srv: Bun.Server<unknown>) {
    if (!sameOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
    if (limited(`chatlog:${clientKey(req, srv)}`, 20, 60 * 60 * 1000)) return Response.json({ error: "rate" }, { status: 429 });
    const raw = await req.text();
    let body: { platform?: unknown; channel?: unknown } = {};
    try {
      if (raw.length < 200) body = JSON.parse(raw);
    } catch {}
    const { platform, channel } = body;
    if (typeof platform !== "string" || typeof channel !== "string" || !PATTERNS[platform]?.test(channel)) {
      return Response.json({ error: "channel" }, { status: 400 });
    }
    const now = Date.now();
    if (recentFor.get(platform, channel, now - REPEAT_MS)!.n === 0) insert.run(platform, channel, now);
    return new Response(null, { status: 204 });
  }

  return {
    routes: { "/api/chat/connect": { POST: handle } },
    stats: () => ({ latest: latest.all(), channels: byChannel.all() }),
  };
}
