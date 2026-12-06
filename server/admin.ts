import type { Database } from "bun:sqlite";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { YEARS, songsFor, type Song } from "../src/data";
import songs from "../src/data/songs.json";

type Handler = (req: Request, server: Bun.Server<unknown>) => Response | Promise<Response>;
type Routes = Record<string, Handler | { GET?: Handler; POST?: Handler }>;

type Deps = {
  db: Database;
  dist: string;
  clientKey: (req: Request, server: Bun.Server<unknown>) => string;
  chatStats: () => unknown;
};

const DAY = 24 * 60 * 60 * 1000;
const CHART_DAYS = 30;
const FINISHED_YEARS = 40;
const STATS_CACHE_MS = 30_000;
const SESSION_MS = 8 * 60 * 60 * 1000;
const CHALLENGE_MS = 2 * 60 * 1000;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
// ES256 and RS256 cover every platform authenticator and security key in use.
const ALGS: Record<number, { key: RsaHashedImportParams | EcKeyImportParams; verify: AlgorithmIdentifier | EcdsaParams }> = {
  [-7]: { key: { name: "ECDSA", namedCurve: "P-256" }, verify: { name: "ECDSA", hash: "SHA-256" } },
  [-257]: { key: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, verify: "RSASSA-PKCS1-v1_5" },
};

const HEADERS = {
  "content-security-policy": [
    "default-src 'self'",
    "script-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "form-action 'none'",
  ].join("; "),
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
  "cache-control": "no-store",
};

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: HEADERS });
const notFound = () => new Response("not found", { status: 404, headers: HEADERS });

const b64url = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes as Uint8Array).toString("base64url");
const unb64url = (text: unknown) => (typeof text === "string" ? new Uint8Array(Buffer.from(text, "base64url")) : null);
const sha256 = (data: Uint8Array | string) => new Uint8Array(new Bun.CryptoHasher("sha256").update(data).digest());

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** WebAuthn ECDSA signatures are DER; WebCrypto wants raw r || s. */
function derToRaw(der: Uint8Array) {
  if (der[0] !== 0x30) return null;
  let i = 2;
  const parts: Uint8Array[] = [];
  for (let n = 0; n < 2; n++) {
    if (der[i] !== 0x02) return null;
    const len = der[i + 1];
    let part = der.slice(i + 2, i + 2 + len);
    while (part.length > 32 && part[0] === 0) part = part.slice(1);
    if (part.length > 32) return null;
    const padded = new Uint8Array(32);
    padded.set(part, 32 - part.length);
    parts.push(padded);
    i += 2 + len;
  }
  return new Uint8Array([...parts[0], ...parts[1]]);
}

function warsawOffset(at: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = parts?.match(/GMT([+-])(\d\d):(\d\d)/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000 : 0;
}

export function adminRoutes({ db, dist, clientKey, chatStats }: Deps): Routes {
  const setupToken = process.env.ADMIN_TOKEN ?? "";
  if (setupToken.length < 16) {
    if (setupToken) console.warn("ADMIN_TOKEN is shorter than 16 characters, so the admin panel stays off");
    return { "/admin": notFound, "/admin.html": notFound, "/api/admin/*": notFound };
  }
  const setupHash = sha256(setupToken);

  db.run("CREATE INDEX IF NOT EXISTS ballots_updated_at ON ballots (updated_at)");
  db.run(`CREATE TABLE IF NOT EXISTS admin_passkeys (
    id TEXT PRIMARY KEY,
    public_key BLOB NOT NULL,
    alg INTEGER NOT NULL,
    rp_id TEXT NOT NULL,
    sign_count INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`);
  type Passkey = { id: string; public_key: Uint8Array<ArrayBuffer>; alg: number; rp_id: string; sign_count: number };
  const passkeyCount = db.prepare<{ n: number }, []>("SELECT COUNT(*) AS n FROM admin_passkeys");
  const passkeyIds = db.prepare<{ id: string }, []>("SELECT id FROM admin_passkeys");
  const getPasskey = db.prepare<Passkey, [string]>("SELECT * FROM admin_passkeys WHERE id = ?");
  const addPasskey = db.prepare(
    "INSERT INTO admin_passkeys (id, public_key, alg, rp_id, sign_count, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const setSignCount = db.prepare("UPDATE admin_passkeys SET sign_count = ? WHERE id = ?");

  const sessions = new Map<string, number>();
  const challenges = new Map<string, { kind: "create" | "get"; expires: number }>();
  const failures = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of sessions) if (v < now) sessions.delete(k);
    for (const [k, v] of challenges) if (v.expires < now) challenges.delete(k);
    for (const [k, v] of failures) if (v.resetAt < now) failures.delete(k);
  }, 60_000);

  const over = (key: string, max: number) => {
    const f = failures.get(key);
    return !!f && f.resetAt > Date.now() && f.count >= max;
  };
  // The global cap holds even when someone bypasses Cloudflare and forges CF-Connecting-IP.
  const blocked = (ip: string) => over(ip, MAX_FAILURES) || over("all", MAX_FAILURES * 5);
  const fail = (ip: string, status = 401) => {
    const now = Date.now();
    for (const key of [ip, "all"]) {
      const f = failures.get(key);
      if (!f || f.resetAt < now) failures.set(key, { count: 1, resetAt: now + FAILURE_WINDOW_MS });
      else f.count++;
    }
    return json({ error: "auth" }, status);
  };

  const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer (\S{1,200})$/)?.[1] ?? null;
  const hasSession = (token: string | null) => {
    const expires = token ? sessions.get(token) : undefined;
    return !!expires && expires > Date.now();
  };
  const newSession = () => {
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value!);
    const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
    sessions.set(token, Date.now() + SESSION_MS);
    return token;
  };

  const host = (req: Request) => (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").replace(/:\d+$/, "");
  // The credential is bound to its rpId; the page origin must be that host over HTTPS (or localhost in dev).
  const originOk = (req: Request, origin: unknown, rpId: string) => {
    if (typeof origin !== "string" || origin !== req.headers.get("origin")) return false;
    try {
      const url = new URL(origin);
      return url.hostname === rpId && (url.protocol === "https:" || rpId === "localhost");
    } catch {
      return false;
    }
  };

  const newChallenge = (kind: "create" | "get") => {
    if (challenges.size >= 100) challenges.delete(challenges.keys().next().value!);
    const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
    challenges.set(challenge, { kind, expires: Date.now() + CHALLENGE_MS });
    return challenge;
  };
  const takeChallenge = (challenge: unknown, kind: "create" | "get") => {
    if (typeof challenge !== "string") return false;
    const entry = challenges.get(challenge);
    challenges.delete(challenge);
    return !!entry && entry.kind === kind && entry.expires > Date.now();
  };

  /** Checks clientDataJSON and authenticatorData shared by both ceremonies; returns the sign count. */
  function checkCeremony(req: Request, kind: "create" | "get", rpId: string, clientData: Uint8Array, authData: Uint8Array) {
    let client: { type?: unknown; challenge?: unknown; origin?: unknown };
    try {
      client = JSON.parse(new TextDecoder().decode(clientData));
    } catch {
      return null;
    }
    if (client.type !== `webauthn.${kind}` || !takeChallenge(client.challenge, kind)) return null;
    if (!originOk(req, client.origin, rpId) || authData.length < 37) return null;
    if (!sameBytes(authData.slice(0, 32), sha256(rpId))) return null;
    // User present and user verified: the device's PIN or biometrics stand in for a password.
    if ((authData[32] & 0x05) !== 0x05) return null;
    return new DataView(authData.buffer, authData.byteOffset).getUint32(33);
  }

  async function readBody(req: Request) {
    const raw = await req.text();
    if (raw.length > 8192) return null;
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  // Before any passkey exists, the setup token may add the first; after that only a signed-in admin can add more.
  function mayRegister(req: Request) {
    const token = bearer(req);
    if (hasSession(token)) return true;
    if (!token || passkeyCount.get()!.n > 0) return false;
    return sameBytes(sha256(token), setupHash);
  }

  async function registerOptions(req: Request, srv: Bun.Server<unknown>) {
    const ip = clientKey(req, srv);
    if (blocked(ip)) return json({ error: "rate" }, 429);
    if (!mayRegister(req)) return fail(ip);
    return json({
      challenge: newChallenge("create"),
      rpId: host(req),
      userId: b64url(crypto.getRandomValues(new Uint8Array(16))),
      exclude: passkeyIds.all().map((p) => p.id),
    });
  }

  async function register(req: Request, srv: Bun.Server<unknown>) {
    const ip = clientKey(req, srv);
    if (blocked(ip)) return json({ error: "rate" }, 429);
    if (!mayRegister(req)) return fail(ip);
    const body = await readBody(req);
    const id = typeof body?.id === "string" && /^[\w-]{16,1024}$/.test(body.id) ? body.id : null;
    const publicKey = unb64url(body?.publicKey);
    const clientData = unb64url(body?.clientDataJSON);
    const authData = unb64url(body?.authenticatorData);
    const alg = ALGS[body?.alg as number];
    if (!id || !publicKey || !clientData || !authData || !alg) return fail(ip, 400);
    const rpId = host(req);
    const signCount = checkCeremony(req, "create", rpId, clientData, authData);
    if (signCount === null) return fail(ip);
    try {
      await crypto.subtle.importKey("spki", publicKey, alg.key, false, ["verify"]);
    } catch {
      return fail(ip, 400);
    }
    if (getPasskey.get(id)) return json({ error: "exists" }, 409);
    addPasskey.run(id, publicKey, body!.alg as number, rpId, signCount, Date.now());
    return json({ token: newSession() });
  }

  function loginOptions(req: Request, srv: Bun.Server<unknown>) {
    const ip = clientKey(req, srv);
    if (blocked(ip)) return json({ error: "rate" }, 429);
    // Unanswered challenges count too, so nobody can churn through them.
    fail(ip);
    return json({ challenge: newChallenge("get"), rpId: host(req) });
  }

  async function login(req: Request, srv: Bun.Server<unknown>) {
    const ip = clientKey(req, srv);
    if (blocked(ip)) return json({ error: "rate" }, 429);
    const body = await readBody(req);
    const passkey = typeof body?.id === "string" ? getPasskey.get(body.id) : null;
    const clientData = unb64url(body?.clientDataJSON);
    const authData = unb64url(body?.authenticatorData);
    const signature = unb64url(body?.signature);
    if (!passkey || !clientData || !authData || !signature) return fail(ip);
    const signCount = checkCeremony(req, "get", passkey.rp_id, clientData, authData);
    if (signCount === null) return fail(ip);
    // A counter that stops growing means a cloned key; synced passkeys always report 0.
    if (passkey.sign_count > 0 && signCount <= passkey.sign_count) return fail(ip);
    const alg = ALGS[passkey.alg];
    const sig = passkey.alg === -7 ? derToRaw(signature) : signature;
    if (!alg || !sig) return fail(ip);
    let ok = false;
    try {
      const key = await crypto.subtle.importKey("spki", passkey.public_key, alg.key, false, ["verify"]);
      ok = await crypto.subtle.verify(alg.verify, key, sig, new Uint8Array([...authData, ...sha256(clientData)]));
    } catch {}
    if (!ok) return fail(ip);
    setSignCount.run(signCount, passkey.id);
    failures.delete(ip);
    return json({ token: newSession() });
  }

  const perVoter = db.prepare<{ n: number; first: number; last: number }, []>(
    "SELECT COUNT(*) AS n, MIN(updated_at) AS first, MAX(updated_at) AS last FROM ballots GROUP BY voter",
  );
  // Kept up to date with every saved vote, so no GROUP BY over all ballots.
  const perSong = db.prepare<{ year: number; song: string; n: number }, []>(
    "SELECT year, song, n FROM tallies WHERE n > 0",
  );
  // Integer division buckets by Warsaw day; DST shifts the edge by an hour on two days a year.
  const perDay = db.prepare<{ d: number; n: number }, [number, number]>(
    "SELECT (updated_at + ?1) / 86400000 AS d, COUNT(*) AS n FROM ballots WHERE updated_at >= ?2 GROUP BY d",
  );
  const countSince = db.prepare<{ n: number }, [number]>("SELECT COUNT(*) AS n FROM ballots WHERE updated_at >= ?");
  const songInfo = new Map((songs as Song[]).map((s) => [s.id, s]));
  const brief = (s: Song) => ({ id: s.id, year: s.year, title: s.title, artist: s.artist });

  let cache: { at: number; data: unknown } | null = null;

  function buildStats() {
    const now = Date.now();
    const offset = warsawOffset(now);
    const today = Math.floor((now + offset) / DAY);
    const firstDay = today - CHART_DAYS + 1;

    const voters = perVoter.all();
    const yearsPerPlayer = new Array<number>(YEARS.length + 1).fill(0);
    const newPerDay = new Map<number, number>();
    for (const v of voters) {
      yearsPerPlayer[Math.min(v.n, YEARS.length)]++;
      const d = Math.floor((v.first + offset) / DAY);
      if (d >= firstDay) newPerDay.set(d, (newPerDay.get(d) ?? 0) + 1);
    }
    const votesPerDay = new Map(perDay.all(offset, firstDay * DAY - offset).map((r) => [r.d, r.n]));
    const daily = Array.from({ length: CHART_DAYS }, (_, i) => {
      const d = firstDay + i;
      return { day: new Date(d * DAY).toISOString().slice(0, 10), newPlayers: newPerDay.get(d) ?? 0, votes: votesPerDay.get(d) ?? 0 };
    });

    const byYear = new Map<number, Map<string, number>>();
    for (const r of perSong.all()) {
      const m = byYear.get(r.year) ?? new Map<string, number>();
      m.set(r.song, r.n);
      byYear.set(r.year, m);
    }

    const top: { song: Song; n: number; share: number }[] = [];
    const unvoted: ReturnType<typeof brief>[] = [];
    const orphans: { song: string; year: number; n: number; reason: "missing" | "moved" | "hidden"; title?: string; artist?: string }[] = [];
    let totalVotes = 0;
    const perYear = YEARS.map((year) => {
      const inGame = songsFor(year);
      const ids = new Set(inGame.map((s) => s.id));
      const counts = byYear.get(year) ?? new Map<string, number>();
      let votes = 0;
      for (const [song, n] of counts) {
        votes += n;
        if (ids.has(song)) continue;
        const info = songInfo.get(song);
        orphans.push({ song, year, n, reason: !info ? "missing" : info.year !== year ? "moved" : "hidden", title: info?.title, artist: info?.artist });
      }
      totalVotes += votes;
      const ranked = inGame
        .map((song) => ({ song, n: counts.get(song.id) ?? 0, share: votes ? (counts.get(song.id) ?? 0) / votes : 0 }))
        .sort((a, b) => b.n - a.n);
      for (const r of ranked) (r.n ? top.push(r) : unvoted.push(brief(r.song)));
      const leader = ranked[0]?.n ? ranked[0] : null;
      return {
        year,
        votes,
        voted: ranked.filter((r) => r.n).length,
        songs: inGame.length,
        top: ranked.filter((r) => r.n).slice(0, 3).map((r) => ({ ...brief(r.song), n: r.n, share: r.share })),
        leaderShare: leader?.share ?? 0,
      };
    });
    top.sort((a, b) => b.n - a.n || b.share - a.share);
    orphans.sort((a, b) => b.n - a.n);

    return {
      generatedAt: now,
      finishedYears: FINISHED_YEARS,
      players: {
        total: voters.length,
        active24h: voters.filter((v) => v.last >= now - DAY).length,
        active7d: voters.filter((v) => v.last >= now - 7 * DAY).length,
        new24h: voters.filter((v) => v.first >= now - DAY).length,
        new7d: voters.filter((v) => v.first >= now - 7 * DAY).length,
        finished: voters.filter((v) => v.n >= FINISHED_YEARS).length,
      },
      votes: { total: totalVotes, last24h: countSince.get(now - DAY)!.n },
      daily,
      yearsPerPlayer,
      perYear,
      topSongs: top.slice(0, 25).map((r) => ({ ...brief(r.song), n: r.n, share: r.share })),
      unvoted,
      orphans,
      chat: chatStats(),
    };
  }

  function stats(req: Request, srv: Bun.Server<unknown>) {
    const ip = clientKey(req, srv);
    if (blocked(ip)) return json({ error: "rate" }, 429);
    if (!hasSession(bearer(req))) return req.headers.has("authorization") ? fail(ip) : json({ error: "auth" }, 401);
    if (!cache || Date.now() - cache.at > STATS_CACHE_MS) cache = { at: Date.now(), data: buildStats() };
    return json(cache.data);
  }

  function logout(req: Request) {
    const token = bearer(req);
    if (token) sessions.delete(token);
    return json({ ok: true });
  }

  const page = () =>
    new Response(Bun.file(join(dist, "admin.html")), {
      headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" },
    });

  return {
    "/admin": { GET: page },
    "/admin.html": notFound,
    "/api/admin/stats": { GET: stats },
    "/api/admin/register/options": { POST: registerOptions },
    "/api/admin/register": { POST: register },
    "/api/admin/login/options": { POST: loginOptions },
    "/api/admin/login": { POST: login },
    "/api/admin/logout": { POST: logout },
    "/api/admin/*": notFound,
  };
}
