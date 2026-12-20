/** A knockout between the songs of a tape, kept as its seed and the choices so far, so it replays the same. */
export type DuelSave = { entrants: string[]; seed: number; choices: (0 | 1)[] };

export type DuelState = {
  /** The two songs to choose between; null once a champion is left. */
  pair: [string, string] | null;
  champion: string | null;
  round: number;
  /** Songs that entered the current round. */
  roundSize: number;
  done: number;
  total: number;
  /** Losers in the order they went out; the last one lost the final. */
  out: string[];
  /** The songs each song knocked out, in order. */
  beaten: Map<string, string[]>;
  last: { winner: string; loser: string } | null;
};

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], next: () => number) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const newDuel = (entrants: string[]): DuelSave => ({
  entrants,
  seed: Math.floor(Math.random() * 2 ** 32),
  choices: [],
});

export function replay({ entrants, seed, choices }: DuelSave): DuelState {
  const next = random(seed);
  let queue = shuffle(entrants, next);
  let winners: string[] = [];
  let round = 1;
  let roundSize = queue.length;
  const out: string[] = [];
  const beaten = new Map<string, string[]>();
  let last: DuelState["last"] = null;

  // An odd song out goes through to the next round without a match.
  const settle = () => {
    while (queue.length < 2) {
      winners.push(...queue);
      queue = [];
      if (winners.length < 2) return;
      round++;
      roundSize = winners.length;
      queue = shuffle(winners, next);
      winners = [];
    }
  };

  settle();
  for (const choice of choices) {
    if (queue.length < 2) break;
    const [winner, loser] = choice === 0 ? [queue[0], queue[1]] : [queue[1], queue[0]];
    queue = queue.slice(2);
    winners.push(winner);
    out.push(loser);
    beaten.set(winner, [...(beaten.get(winner) ?? []), loser]);
    last = { winner, loser };
    settle();
  }

  return {
    pair: queue.length >= 2 ? [queue[0], queue[1]] : null,
    champion: queue.length < 2 && winners.length === 1 ? winners[0] : null,
    round,
    roundSize,
    done: out.length,
    total: Math.max(0, entrants.length - 1),
    out,
    beaten,
    last,
  };
}

export function roundName(size: number, round: number) {
  if (size <= 2) return "Finał";
  if (size <= 4) return "Półfinał";
  if (size <= 8) return "Ćwierćfinał";
  return `Runda ${round}`;
}

/** True when a saved duel was made from exactly these songs. */
export function sameEntrants(save: DuelSave | null, songs: string[]): save is DuelSave {
  if (!save || save.entrants.length !== songs.length) return false;
  const set = new Set(songs);
  return save.entrants.every((id) => set.has(id));
}
