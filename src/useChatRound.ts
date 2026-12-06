import { useCallback, useEffect, useRef, useState } from "react";
import { parseVote } from "./chat";
import type { ChatSession } from "./useChat";

export type RoundStatus = "idle" | "open" | "closed";
export type ChatRound = {
  status: RoundStatus;
  counts: number[];
  votes: number;
  /** Songs with the most votes; more than one means a tie. */
  leaders: number[];
  start: () => void;
  stop: () => void;
};

const FLUSH_MS = 120;
let lastRound = 0;

/**
 * One year's chat vote: one ballot per person, the latest number wins, hidden songs don't count.
 * `allRevealed` opens the vote when the streamer chose to start it once every song is uncovered.
 */
export function useChatRound(
  chat: ChatSession | null,
  songCount: number,
  revealed: boolean[],
  allRevealed: boolean,
): ChatRound {
  const [round] = useState(() => ++lastRound);
  const [status, setStatus] = useState<RoundStatus>(() => (chat?.voteStart === "now" ? "open" : "idle"));
  const [counts, setCounts] = useState<number[]>(() => Array(songCount).fill(0));
  const ballots = useRef(new Map<string, number>());
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const subscribe = chat?.subscribe;
  const reportRound = chat?.reportRound;
  const voteStart = chat?.voteStart;

  useEffect(() => {
    if (voteStart === "revealed" && allRevealed) setStatus((s) => (s === "idle" ? "open" : s));
  }, [voteStart, allRevealed]);

  useEffect(() => {
    if (!subscribe || status !== "open") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Big chats send many votes a second, so the counts update in small batches.
    const flush = () => {
      timer = undefined;
      const next = Array<number>(songCount).fill(0);
      for (const i of ballots.current.values()) next[i]++;
      setCounts(next);
    };
    const unsubscribe = subscribe(({ userId, text }) => {
      const number = parseVote(text);
      if (number === null) return;
      const i = number - 1;
      if (i < 0 || i >= songCount || !revealedRef.current[i] || ballots.current.get(userId) === i) return;
      ballots.current.set(userId, i);
      timer ??= setTimeout(flush, FLUSH_MS);
    });
    return () => {
      unsubscribe();
      if (timer !== undefined) {
        clearTimeout(timer);
        flush();
      }
    };
  }, [subscribe, status, songCount]);

  const votes = counts.reduce((a, b) => a + b, 0);
  useEffect(() => reportRound?.(round, votes), [reportRound, round, votes]);

  const max = Math.max(0, ...counts);
  const leaders = max > 0 ? counts.flatMap((n, i) => (n === max ? [i] : [])) : [];
  const start = useCallback(() => setStatus("open"), []);
  const stop = useCallback(() => setStatus((s) => (s === "open" ? "closed" : s)), []);
  return { status, counts, votes, leaders, start, stop };
}
