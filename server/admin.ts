// Temporary admin endpoint for fixing a song's YouTube video and start; on only with ADMIN=1. Remove before release.
import { join } from "node:path";

const CHECK = join(import.meta.dir, "..", "data", "youtube", "check.json");
const VIDEO_ID = /^[\w-]{11}$/;

export const adminEnabled = process.env.ADMIN === "1";

let saving = Promise.resolve();

export async function handleAdminSong(req: Request) {
  if (!adminEnabled) return new Response("not found", { status: 404 });
  const { id, youtubeId, start, apple } = await req.json();
  if (typeof id !== "string" || (!apple && (!VIDEO_ID.test(youtubeId) || !Number.isFinite(start) || start < 0))) {
    return Response.json({ error: "bad input" }, { status: 400 });
  }
  // Same record shape as the /check page, so apply-youtube.mjs picks it up.
  const record = apple
    ? { id, youtubeId: null, timestamp: "none", start: null, song: "wrong", note: "admin: Apple", at: new Date().toISOString() }
    : { id, youtubeId, timestamp: "fixed", start: Math.round(start), song: "ok", note: "admin", at: new Date().toISOString() };
  saving = saving.then(async () => {
    const file = Bun.file(CHECK);
    const checks = (await file.exists()) ? await file.json() : {};
    checks[id] = record;
    await Bun.write(CHECK, JSON.stringify(checks, null, 1) + "\n");
  });
  await saving;
  return Response.json({ ok: true });
}
