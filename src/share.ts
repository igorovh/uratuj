import songs from "./data/songs.json";

type Picks = Record<number, string>;

const FIRST_YEAR = 1980;
const LAST_YEAR = 2025;
const YEAR_COUNT = LAST_YEAR - FIRST_YEAR + 1;

// One hex digit per year: the song's place in that year's list. Reordering songs.json breaks old links.
const idsByYear = new Map<number, string[]>();
for (const song of songs) idsByYear.set(song.year, [...(idsByYear.get(song.year) ?? []), song.id]);

export const SHARE_CODE = new RegExp(`^[0-9a-f-]{${YEAR_COUNT}}$`);

export function encodePicks(picks: Picks): string {
  let code = "";
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
    const index = idsByYear.get(year)?.indexOf(picks[year]) ?? -1;
    code += index >= 0 && index < 16 ? index.toString(16) : "-";
  }
  return code;
}

export function decodePicks(code: string): Picks | null {
  if (!SHARE_CODE.test(code)) return null;
  const picks: Picks = {};
  [...code].forEach((char, i) => {
    const id = char === "-" ? undefined : idsByYear.get(FIRST_YEAR + i)?.[parseInt(char, 16)];
    if (id) picks[FIRST_YEAR + i] = id;
  });
  return picks;
}

export const sharePath = (picks: Picks) => `/k/${encodePicks(picks)}`;
