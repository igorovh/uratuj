import songs from "./data/songs.json";
import v1 from "./data/share-v1.json";
import v2 from "./data/share-v2.json";
import v3 from "./data/share-v3.json";
import v4 from "./data/share-v4.json";

type Picks = Record<number, string>;

const FIRST_YEAR = 1980;
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

// Each version freezes the song order of every year, so editing songs.json never changes what an old link shows.
// v1 links have no prefix: 46 years, one hex digit each. Later versions start with "v<n>-".
const VERSIONS: Record<number, string[][]> = { 1: v1, 2: v2, 3: v3, 4: v4 };
const CURRENT = 4;
const known = new Set(songs.map((s) => s.id));

export const SHARE_CODE = /^(?:v(\d+)-)?([0-9a-z-]{1,60})$/;

export function encodePicks(picks: Picks): string {
  const order = VERSIONS[CURRENT];
  const code = order.map((ids, i) => {
    const index = ids.indexOf(picks[FIRST_YEAR + i]);
    return index >= 0 ? DIGITS[index] : "-";
  });
  return `v${CURRENT}-${code.join("")}`;
}

export function decodePicks(code: string): Picks | null {
  const match = SHARE_CODE.exec(code);
  const order = match && VERSIONS[match[1] ? Number(match[1]) : 1];
  if (!match || !order || match[2].length !== order.length) return null;
  const picks: Picks = {};
  [...match[2]].forEach((char, i) => {
    const id = char === "-" ? undefined : order[i][DIGITS.indexOf(char)];
    // Songs removed since the link was made leave their year empty.
    if (id && known.has(id)) picks[FIRST_YEAR + i] = id;
  });
  return Object.keys(picks).length ? picks : null;
}

export const sharePath = (picks: Picks) => `/k/${encodePicks(picks)}`;
