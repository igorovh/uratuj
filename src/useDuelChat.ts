import { useEffect, useRef, useState } from "react";
import { parseVote } from "./chat";
import type { ChatSession } from "./useChat";

export type DuelVotes = { numbers: [number, number]; counts: [number, number]; total: number; leader: 0 | 1 | null };

const FLUSH_MS = 120;
let lastRound = 1_000_000;

/** Numbers for a match: 1 and 2, then 3 and 4, so a late vote for the last pair can't land on this one. */
export const duelNumbers = (match: number): [number, number] => (match % 2 === 0 ? [1, 2] : [3, 4]);

/** Chat votes for one match of the duel: one ballot per person, the latest one counts. */
export function useDuelChat(chat: ChatSession | null, match: number): DuelVotes {
  const numbers = duelNumbers(match);
  const [counts, setCounts] = useState<[number, number]>([0, 0]);
  const ballots = useRef(new Map<string, 0 | 1>());
  const [round] = useState(() => ++lastRound);
  const subscribe = chat?.subscribe;
  const reportRound = chat?.reportRound;
  const [first, second] = numbers;

  useEffect(() => {
    if (!subscribe) return;
    ballots.current = new Map();
    setCounts([0, 0]);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Big chats send many votes a second, so the counts update in small batches.
    const flush = () => {
      timer = undefined;
      const next: [number, number] = [0, 0];
      for (const side of ballots.current.values()) next[side]++;
      setCounts(next);
    };
    const unsubscribe = subscribe(({ userId, text }) => {
      const number = parseVote(text);
      const side = number === first ? 0 : number === second ? 1 : null;
      if (side === null || ballots.current.get(userId) === side) return;
      ballots.current.set(userId, side);
      timer ??= setTimeout(flush, FLUSH_MS);
    });
    return () => {
      unsubscribe();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [subscribe, match, first, second]);

  const total = counts[0] + counts[1];
  useEffect(() => reportRound?.(round + match, total), [reportRound, round, match, total]);
  const leader = counts[0] === counts[1] ? null : counts[0] > counts[1] ? 0 : 1;
  return { numbers, counts, total, leader };
}
