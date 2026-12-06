import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { killed } from "./kill";

type Bytes = Uint8Array<ArrayBuffer>;
type Entry = { body: Bytes; br?: Bytes; gzip?: Bytes; type: string; etag: string; cache: string };

const DIST = join(import.meta.dir, "..", "dist");
const DB_PATH = process.env.DB_PATH ?? join(import.meta.dir, "..", "data", "votes.sqlite");
// Old builds' assets stay on the volume, so pages cached before a deploy still find their scripts.
const ARCHIVE = join(dirname(DB_PATH), "assets");
const ARCHIVE_DAYS = 30;

const IMMUTABLE = { "cache-control": "public, max-age=31536000, immutable" };
const PUBLIC = { "cache-control": "public, max-age=3600", "cloudflare-cdn-cache-control": "max-age=86400" };
// Browsers recheck the page every visit; Cloudflare holds it a minute and serves it stale if this server stalls.
const HTML = {
  "cache-control": "no-cache",
  "cloudflare-cdn-cache-control": "max-age=60, stale-while-revalidate=600, stale-if-error=86400",
};

const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json|xml))|image\/svg/;

function entry(body: Bytes, type: string, cache: string): Entry {
  const e: Entry = { body, type, cache, etag: `"${Bun.hash(body).toString(36)}"` };
  if (COMPRESSIBLE.test(type) && body.length > 1024) {
    e.br = brotliCompressSync(body);
    e.gzip = gzipSync(body, { level: 9 });
  }
  return e;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
  );
}

const files = new Map<string, Entry>();
for (const path of walk(DIST)) {
  const url = "/" + relative(DIST, path).split(sep).join("/");
  if (url === "/index.html") continue;
  const immutable = url.startsWith("/assets/");
  files.set(url, entry(await Bun.file(path).bytes(), Bun.file(path).type, immutable ? "immutable" : "public"));
}

function archiveAssets() {
  try {
    mkdirSync(ARCHIVE, { recursive: true });
    const current = new Set<string>();
    for (const path of walk(join(DIST, "assets"))) {
      const name = relative(join(DIST, "assets"), path);
      current.add(name);
      if (!existsSync(join(ARCHIVE, name))) copyFileSync(path, join(ARCHIVE, name));
    }
    const cutoff = Date.now() - ARCHIVE_DAYS * 24 * 60 * 60 * 1000;
    for (const path of walk(ARCHIVE)) {
      if (!current.has(relative(ARCHIVE, path)) && statSync(path).mtimeMs < cutoff) unlinkSync(path);
    }
  } catch (error) {
    console.error("asset archive:", (error as Error).message);
  }
}
archiveAssets();

const template = await Bun.file(join(DIST, "index.html")).text();
const htmlCache = new Map<string, Entry>();

/** index.html as served now; the analytics tag goes away when switched off. */
export function indexHtml() {
  return killed("analytics") ? template.replace(/\s*<script[^>]*umami[^>]*><\/script>/, "") : template;
}

function pick(req: Request, e: Entry, headers: Record<string, string>) {
  if (req.headers.get("if-none-match")?.replace(/^W\//, "") === e.etag) return new Response(null, { status: 304, headers: { ...headers, etag: e.etag } });
  const accept = req.headers.get("accept-encoding") ?? "";
  const [body, encoding] =
    e.br && /\bbr\b/.test(accept) ? [e.br, "br"] : e.gzip && /\bgzip\b/.test(accept) ? [e.gzip, "gzip"] : [e.body, null];
  return new Response(body, {
    headers: {
      ...headers,
      "content-type": e.type,
      etag: e.etag,
      ...(e.br ? { vary: "accept-encoding" } : {}),
      ...(encoding ? { "content-encoding": encoding } : {}),
    },
  });
}

/** Serves a page built from index.html; `key` names it so the compressed copy is reused. */
export function htmlResponse(req: Request, key: string, build: () => string, security: Record<string, string>) {
  const fullKey = `${killed("analytics") ? "a0" : "a1"}:${key}`;
  let e = htmlCache.get(fullKey);
  if (!e) {
    e = entry(new TextEncoder().encode(build()), "text/html;charset=utf-8", "html");
    if (htmlCache.size >= 1000) htmlCache.delete(htmlCache.keys().next().value!);
    htmlCache.set(fullKey, e);
  }
  return pick(req, e, { ...security, ...HTML });
}

export async function serveStatic(req: Request, security: Record<string, string>) {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url).pathname);
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const e = files.get(pathname);
  if (e) return pick(req, e, { ...security, ...(e.cache === "immutable" ? IMMUTABLE : PUBLIC) });

  if (pathname.startsWith("/assets/")) {
    const name = pathname.slice("/assets/".length);
    const old = !name.includes("/") && !name.includes("\\") && !name.startsWith(".") ? Bun.file(join(ARCHIVE, name)) : null;
    if (old && (await old.exists())) return new Response(old, { headers: { ...security, ...IMMUTABLE } });
    // A missing script must not come back as the HTML page, or caches would keep that as JavaScript.
    return new Response("not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  return htmlResponse(req, "/", indexHtml, security);
}
