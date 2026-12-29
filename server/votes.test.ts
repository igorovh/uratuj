import { Database } from "bun:sqlite";
import { beforeEach, expect, test } from "bun:test";
import { FULL_SIZE, type Size, songsFor } from "../src/data";
import { rankSongs } from "../src/ranking";
import { type Stats, type StatsResponse, formatShare, fromResponse, voteKey, winningSong, withUnsent, yearStats } from "../src/voteStats";
import { flushVotes, openVotes, queueVotes, rebuildStats, statsResponse } from "./votes";

const YEAR = 1980;
const full = songsFor(YEAR).map((s) => s.id);
const top10 = songsFor(YEAR, 10).map((s) => s.id);
const top5 = songsFor(YEAR, 5).map((s) => s.id);
const outside = full.find((id) => !top5.includes(id))!;

let db: Database;
beforeEach(() => openVotes((db = new Database(":memory:"))));

function vote(voter: number, songId: string, size?: Size) {
  expect(queueVotes(voter.toString(16).padStart(64, "0").slice(-32), [{ year: YEAR, songId, size }])).toBe(true);
  flushVotes();
}

async function stats() {
  rebuildStats();
  return (await statsResponse(new Request("http://x/api/stats")).json()) as StatsResponse;
}

const shares = async (ids: string[], size: Size) => yearStats(fromResponse(await stats()), YEAR, ids, size);

test("short lists use this session's top songs and keep a previous pick exactly once", () => {
  const ranking = { [YEAR]: [...full].reverse() };
  const ids = (size: Size, keep?: string) => songsFor(YEAR, size, keep, ranking).map((song) => song.id);
  for (const size of [5, 10, 15] as const) {
    expect(ids(size).sort()).toEqual(full.slice(-size).sort());
    expect(ids(size, full[0]).sort()).toEqual([full[0], ...full.slice(-size)].sort());
    expect(ids(size, full.at(-1))).toEqual(ids(size));
  }
  expect(ids(20)).toEqual(full);
});

test("1995 uses full ballots, breaks ties by views and keeps the displayed order until a new session", () => {
  const mys = "1995-myslovitz-krotka-piosenka-o-milosci";
  const swing = "1995-elektryczne-gitary-hustawka";
  const counts = {
    "1995-removed": 100,
    "1995-liroy-scyzoryk": 9,
    "1995-varius-manx-pocaluj-noc": 8,
    "1995-hey-list": 7,
    "1995-bayer-full-wszyscy-polacy-to-jedna-rodzina": 6,
    [mys]: 5,
    [swing]: 4,
  };
  const years = { 1995: { total: 139, counts } };
  const session = rankSongs(years);
  const titles = (ranking: typeof session) => songsFor(1995, 5, undefined, ranking).map((song) => song.title);
  const first = ["Pocałuj noc", "Scyzoryk", "List", "Wszyscy Polacy to jedna rodzina", "Krótka piosenka o miłości"];
  expect(titles(session)).toEqual(first);

  // Huśtawka has more YouTube views, so one more vote wins the tie for fifth place.
  counts[swing]++;
  expect(titles(rankSongs(years))).toEqual(["Pocałuj noc", "Scyzoryk", "Huśtawka", "List", "Wszyscy Polacy to jedna rodzina"]);
  expect(titles(session)).toEqual(first);
});

test("rounded shares distinguish a single vote from no votes and unanimity", () => {
  expect([0, 1 / 1000, 2 / 3, 999 / 1000, 1].map(formatShare)).toEqual(["0%", "<1%", "67%", ">99%", "100%"]);
});

test("only a clear winner on the current list can take over playback", () => {
  const counts = { [top5[0]]: 502, [top5[1]]: 501, [outside]: 2000 };
  expect(winningSong(top5, counts)).toBe(top5[0]);
  expect(winningSong(top5, {})).toBeNull();
  const tied = withUnsent({ 20: { [YEAR]: counts } }, { [YEAR]: voteKey(top5[1], 5) }, {});
  expect(winningSong(top5, yearStats(tied, YEAR, top5, 5).counts)).toBeNull();
  expect(winningSong(top5, { ...counts, [top5[1]]: 502, [top5[4]]: 503 })).toBe(top5[4]);
});

test("a vote counts in its own version and in shorter ones, never in longer ones", async () => {
  vote(1, top5[0], 20);
  vote(2, top5[1], 10);
  vote(3, top5[2], 5);
  expect((await shares(top5, 5)).total).toBe(3);
  expect((await shares(top10, 10)).total).toBe(2);
  expect((await shares(full, 20)).total).toBe(1);
});

test("votes for songs outside the top don't lower the shares inside it", async () => {
  vote(1, top5[0], 20);
  vote(2, outside, 20);
  expect(await shares(top5, 5)).toEqual({ total: 1, counts: { [top5[0]]: 1 } });
  expect((await shares(full, 20)).total).toBe(2);
});

test("a saved song from outside the top is compared only with votes of people who could see it", async () => {
  vote(1, outside, 20);
  vote(2, top5[0], 5);
  expect(await shares([...top5, outside], 5)).toEqual({ total: 1, counts: { [outside]: 1 } });
});

test("changing a vote moves it between versions, and a restart counts the same", async () => {
  vote(1, top5[0], 20);
  vote(1, top5[0], 5);
  vote(1, top5[1], 5);
  const live = await stats();
  expect(live.years[YEAR].total).toBe(0);
  expect(live.shorter![5]![YEAR]).toEqual({ [top5[1]]: 1 });
  openVotes(db);
  expect((await stats()).shorter).toEqual(live.shorter);
});

test("a page loaded before the shorter versions votes in the full one", async () => {
  vote(1, top5[0]);
  expect((await stats()).years[YEAR].counts).toEqual({ [top5[0]]: 1 });
});

test("old ballots become full-version votes, and the previous server can write during the deploy", async () => {
  const old = new Database(":memory:");
  old.run(`CREATE TABLE ballots (
    voter BLOB NOT NULL, year INTEGER NOT NULL, song TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (voter, year)
  ) WITHOUT ROWID`);
  const insert = old.prepare(
    `INSERT INTO ballots (voter, year, song, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (voter, year) DO UPDATE SET song = excluded.song, updated_at = excluded.updated_at`,
  );
  insert.run(Buffer.from("01", "hex"), YEAR, top5[0], 1);
  openVotes(old);
  insert.run(Buffer.from("02", "hex"), YEAR, outside, 2);
  openVotes(old);
  expect((await stats()).years[YEAR]).toEqual({ total: 2, counts: { [top5[0]]: 1, [outside]: 1 } });
});

test("an unsent change of vote moves locally from the old version to the new one", () => {
  const base: Stats = { [FULL_SIZE]: { [YEAR]: { [top5[0]]: 3 } } };
  // A bare ID is what browsers stored before the shorter versions.
  const shown = withUnsent(base, { [YEAR]: voteKey(top5[1], 5) }, { [YEAR]: top5[0] });
  expect(yearStats(shown, YEAR, full, 20).counts).toEqual({ [top5[0]]: 2 });
  expect(yearStats(shown, YEAR, top5, 5)).toEqual({ total: 3, counts: { [top5[0]]: 2, [top5[1]]: 1 } });
});
