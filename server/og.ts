import { join } from "node:path";
import { killed } from "./kill";
import { sharedImage } from "./share";

// Each picture fetches 9 covers and encodes a JPEG on the main thread, so only a few run at once.
const MAX_BUILDS = 2;
const MAX_WAITING = 6;

type Image = { jpeg: Uint8Array<ArrayBuffer>; complete: boolean };

const fallback = await Bun.file(join(import.meta.dir, "..", "dist", "og-image.png")).bytes();
// Complete pictures stay in memory; a link always maps to the same picture.
const images = new Map<string, Uint8Array<ArrayBuffer>>();
const pending = new Map<string, Promise<Image | null>>();
let building = 0;
const waiting: (() => void)[] = [];

// Short, so Cloudflare asks again for the full mosaic once the rush is over.
const SHORT = "public, max-age=300";

function fallbackImage() {
  return new Response(fallback, { headers: { "content-type": "image/png", "cache-control": SHORT } });
}

async function build(code: string): Promise<Image | null> {
  if (building >= MAX_BUILDS) await new Promise<void>((resolve) => waiting.push(resolve));
  building++;
  try {
    const built = await sharedImage(code);
    return built && { jpeg: new Uint8Array(built.jpeg), complete: built.complete };
  } finally {
    building--;
    waiting.shift()?.();
  }
}

/** The mosaic for a share code, the generic picture when busy, or null for a bad code. */
export async function shareImage(code: string, allowBuild: boolean) {
  const cached = images.get(code);
  if (cached) return jpegResponse(cached, true);
  let job = pending.get(code);
  if (!job) {
    if (killed("og") || !allowBuild || waiting.length >= MAX_WAITING) return fallbackImage();
    job = build(code).finally(() => pending.delete(code));
    pending.set(code, job);
  }
  const built = await job;
  if (!built) return null;
  if (built.complete) {
    if (images.size >= 500) images.delete(images.keys().next().value!);
    images.set(code, built.jpeg);
  }
  return jpegResponse(built.jpeg, built.complete);
}

function jpegResponse(jpeg: Uint8Array<ArrayBuffer>, complete: boolean) {
  return new Response(jpeg, {
    headers: { "content-type": "image/jpeg", "cache-control": complete ? "public, max-age=604800, immutable" : SHORT },
  });
}
