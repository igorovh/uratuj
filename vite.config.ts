import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFile, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { resolve } from "node:path";

const SHORTLIST_FILE = resolve(import.meta.dirname, "src/data/short-list.json");
const SONGS_FILE = resolve(import.meta.dirname, "src/data/songs.json");
const DEFAULT_TARGET = 10;

type Saved = { target: number; picks: Record<string, string[]> };

async function readShortlist(): Promise<Saved> {
  try {
    return await normalizeShortlist(JSON.parse(await readFile(SHORTLIST_FILE, "utf8")));
  } catch {
    return { target: DEFAULT_TARGET, picks: {} };
  }
}

let songOrder: Map<number, string[]> | null = null;
async function normalizeShortlist(input: unknown): Promise<Saved> {
  if (!songOrder) {
    const songs = JSON.parse(await readFile(SONGS_FILE, "utf8")) as { id: string; year: number; artist: string }[];
    const raw = new Map<number, { id: string; artist: string }[]>();
    for (const song of songs) {
      const list = raw.get(song.year) ?? [];
      list.push(song);
      raw.set(song.year, list);
    }
    songOrder = new Map();
    for (const [year, list] of raw) {
      const seen = new Set<string>();
      const firsts: string[] = [];
      const repeats: string[] = [];
      // Same order the game uses: an artist's second song moves to the back.
      for (const song of list) {
        (seen.has(song.artist) ? repeats : firsts).push(song.id);
        seen.add(song.artist);
      }
      songOrder.set(year, [...firsts, ...repeats]);
    }
  }
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const rawPicks = raw.picks && typeof raw.picks === "object" ? (raw.picks as Record<string, unknown>) : {};
  const picks: Record<string, string[]> = {};
  for (const year of songOrder.keys()) {
    const list = rawPicks[String(year)];
    if (!Array.isArray(list)) continue;
    const chosen = new Set(list.filter((id): id is string => typeof id === "string"));
    const ids = songOrder.get(year)!.filter((id) => chosen.has(id));
    if (ids.length) picks[String(year)] = ids;
  }
  const value = Number(raw.target);
  const target = Number.isInteger(value) && value >= 1 && value <= 20 ? value : DEFAULT_TARGET;
  return { target, picks };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString();
      if (body.length > 2_000_000) reject(new Error("body too large"));
    });
    req.on("end", () => resolveBody(body));
    req.on("error", reject);
  });
}

function curateApi(): Plugin {
  return {
    name: "curate-api",
    apply: "serve",
    configureServer(server) {
      let chain = Promise.resolve();
      server.middlewares.use("/api/curate", (req, res) => {
        const send = (status: number, data: unknown) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(data));
        };
        if (req.method === "GET") {
          readShortlist()
            .then((saved) => send(200, saved))
            .catch((error) => {
              console.error(error);
              send(500, { error: "Nie udało się odczytać pliku." });
            });
          return;
        }
        if (req.method === "POST") {
          readBody(req)
            .then(async (body) => {
              let parsed: unknown;
              try {
                parsed = JSON.parse(body);
              } catch {
                send(400, { error: "Nieprawidłowe dane." });
                return;
              }
              const saved = await normalizeShortlist(parsed);
              chain = chain.catch(() => {}).then(() => writeFile(SHORTLIST_FILE, JSON.stringify(saved, null, 2) + "\n"));
              await chain;
              send(200, saved);
            })
            .catch((error) => {
              console.error(error);
              send(500, { error: "Nie udało się zapisać pliku." });
            });
          return;
        }
        res.statusCode = 405;
        res.end();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), curateApi()],
  // The GitHub Pages mirror lives under /uratuj/; the Coolify server serves from the root.
  base: process.env.BASE_PATH ?? "/",
  input: {
    main: resolve(import.meta.dirname, "index.html"),
    admin: resolve(import.meta.dirname, "admin.html"),
  },
  build: {
    rolldownOptions: {
      output: {
        // React and the song list change rarely, so a code-only deploy leaves them cached in browsers and on the CDN.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "songs", test: /src[\\/]data[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` },
  },
});
