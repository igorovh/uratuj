import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Parts that can be switched off under load: KILL=stats,votes,og,analytics or the same words in /data/kill. */
export type Feature = "stats" | "votes" | "og" | "analytics";

const DB_PATH = process.env.DB_PATH ?? join(import.meta.dir, "..", "data", "votes.sqlite");
const FILE = process.env.KILL_FILE ?? join(dirname(DB_PATH), "kill");

const fromEnv = parse(process.env.KILL ?? "");
let fromFile = new Set<string>();

function parse(text: string) {
  return new Set(text.split(/[\s,]+/).filter(Boolean));
}

// The file can be edited in the container terminal, so no redeploy is needed to turn something off.
function readFile() {
  try {
    fromFile = parse(readFileSync(FILE, "utf8"));
  } catch {
    fromFile = new Set();
  }
}
readFile();
setInterval(readFile, 5_000);

export function killed(feature: Feature) {
  return fromEnv.has(feature) || fromFile.has(feature);
}
