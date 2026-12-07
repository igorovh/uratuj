import jpeg from "jpeg-js";
import songs from "../src/data/songs.json";
import { decodePicks } from "../src/share";

const SITE = "https://uratuj.igor.ovh";
const SIZE = 630;
const PAD = 24;
const PAPER = [0xf7, 0xf5, 0xf0];

const byId = new Map(songs.map((s) => [s.id, s]));
const YEAR_COUNT = new Set(songs.map((s) => s.year)).size;

function savedSongs(code: string) {
  const picks = decodePicks(code);
  if (!picks) return null;
  return Object.keys(picks)
    .map(Number)
    .sort((a, b) => a - b)
    .map((year) => byId.get(picks[year])!)
    .filter(Boolean);
}

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function setMeta(html: string, attr: "property" | "name", key: string, value: string) {
  const pattern = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`);
  return html.replace(pattern, `$1${escape(value)}$2`);
}

/** index.html with a preview of the shared tape, so links unfurl with its covers. */
export function sharedHtml(template: string, code: string) {
  const saved = savedSongs(code);
  if (!saved?.length) return null;
  const artists = [...new Set(saved.map((s) => s.artist))];
  const title = `Kaseta z polskimi przebojami: ${saved.length} z ${YEAR_COUNT} lat`;
  const named = artists.slice(0, 3).join(", ");
  const description = `${named}${artists.length > 3 ? " i inni" : ""}. Posłuchaj i złóż swoją.`;
  const image = `${SITE}/og/k/${code}.jpg`;
  const alt = `Okładki piosenek z kasety: ${named}`;

  let html = template;
  for (const [attr, key, value] of [
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", `${SITE}/k/${code}`],
    ["property", "og:image", image],
    ["property", "og:image:type", "image/jpeg"],
    ["property", "og:image:width", String(SIZE)],
    ["property", "og:image:height", String(SIZE)],
    ["property", "og:image:alt", alt],
    ["name", "twitter:card", "summary"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", alt],
  ] as const) {
    html = setMeta(html, attr, key, value);
  }
  return html.replace("<head>", '<head>\n    <meta name="robots" content="noindex" />');
}

async function cover(url: string | null, size: number) {
  if (!url) return null;
  try {
    const res = await fetch(url.replace(/\d+x\d+bb\.jpg$/, `${size}x${size}bb.jpg`), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    return jpeg.decode(new Uint8Array(await res.arrayBuffer()), { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 64 });
  } catch {
    return null;
  }
}

// Up to 9 covers spread over the whole tape, so every decade shows up.
function spread<T>(items: T[], count: number) {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, i) => items[Math.round((i * (items.length - 1)) / (count - 1))]);
}

/** A square mosaic of the tape's covers, small enough for a "summary" card; `complete` is false if a cover failed. */
export async function sharedImage(code: string) {
  const saved = savedSongs(code);
  if (!saved?.length) return null;
  const grid = saved.length >= 9 ? 3 : saved.length >= 4 ? 2 : 1;
  const gap = grid === 1 ? 0 : 10;
  const tile = Math.floor((SIZE - 2 * PAD - (grid - 1) * gap) / grid);
  const offset = Math.floor((SIZE - grid * tile - (grid - 1) * gap) / 2);
  const picked = spread(saved, grid * grid);
  const covers = await Promise.all(picked.map((s) => cover(s.art, tile)));

  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) data.set([...PAPER, 255], i * 4);
  covers.forEach((img, n) => {
    const x0 = offset + (n % grid) * (tile + gap);
    const y0 = offset + Math.floor(n / grid) * (tile + gap);
    // YouTube thumbnails are 16:9, so every cover is cropped to its centre square.
    const side = img ? Math.min(img.width, img.height) : 0;
    const left = img ? Math.floor((img.width - side) / 2) : 0;
    const top = img ? Math.floor((img.height - side) / 2) : 0;
    for (let y = 0; y < tile; y++) {
      for (let x = 0; x < tile; x++) {
        const out = ((y0 + y) * SIZE + x0 + x) * 4;
        if (!img) {
          data.set([0xd8, 0xd4, 0xca, 255], out);
          continue;
        }
        const sx = left + Math.min(side - 1, Math.floor((x * side) / tile));
        const sy = top + Math.min(side - 1, Math.floor((y * side) / tile));
        const src = (sy * img.width + sx) * 4;
        data.set(img.data.subarray(src, src + 4), out);
      }
    }
  });
  return { jpeg: jpeg.encode({ data, width: SIZE, height: SIZE }, 85).data, complete: covers.every(Boolean) };
}
