import { expect, test } from "bun:test";
import { type DuelSave, replay, roundName, sameEntrants } from "../src/knockout";

const songs = (n: number) => Array.from({ length: n }, (_, i) => `song-${i}`);

// Plays a duel to the end, always keeping `favourite` and otherwise the left song.
function playOut(entrants: string[], favourite = entrants[0], seed = 7) {
  const save: DuelSave = { entrants, seed, choices: [] };
  for (let state = replay(save); state.pair; state = replay(save)) {
    save.choices.push(state.pair[1] === favourite ? 1 : 0);
  }
  return { save, state: replay(save) };
}

test("every size of tape ends with one champion after one match fewer than it has songs", () => {
  for (let n = 2; n <= 47; n++) {
    const { save, state } = playOut(songs(n));
    expect(save.choices.length).toBe(n - 1);
    expect(state.done).toBe(state.total);
    expect(state.champion).not.toBeNull();
    expect(new Set([...state.out, state.champion]).size).toBe(n);
  }
});

test("the song always chosen wins, and it beat a song in every round it played", () => {
  const entrants = songs(47);
  const { state } = playOut(entrants, "song-30");
  expect(state.champion).toBe("song-30");
  const beaten = state.beaten.get("song-30")!;
  expect(beaten).toContain(state.out.at(-1)!);
  expect(beaten.length).toBeGreaterThanOrEqual(5);
});

test("undoing a choice brings back the same pair", () => {
  const save: DuelSave = { entrants: songs(20), seed: 42, choices: [0, 1, 1, 0, 1] };
  const before = replay({ ...save, choices: save.choices.slice(0, -1) });
  expect(replay({ ...save, choices: save.choices.slice(0, -1) }).pair).toEqual(before.pair);
  expect(replay(save).last).toEqual({ winner: before.pair![1], loser: before.pair![0] });
});

test("rounds are named by the songs left in them", () => {
  expect([2, 3, 4, 8, 9].map((n) => roundName(n, 3))).toEqual(["Finał", "Półfinał", "Półfinał", "Ćwierćfinał", "Runda 3"]);
});

test("a saved duel only belongs to the same set of songs", () => {
  const save: DuelSave = { entrants: ["a", "b", "c"], seed: 1, choices: [] };
  expect(sameEntrants(save, ["c", "a", "b"])).toBe(true);
  expect(sameEntrants(save, ["a", "b"])).toBe(false);
  expect(sameEntrants(save, ["a", "b", "d"])).toBe(false);
});
