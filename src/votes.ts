import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Picks } from "./App";
import type { Ranking, Size } from "./data";
import { rankSongs } from "./ranking";
import { useStored } from "./storage";
import { type Stats, type StatsResponse, fromResponse, parseVote, voteKey, withUnsent } from "./voteStats";

/** The version each pick was made in; missing means all 20 songs. */
export type PickSizes = Record<number, Size>;

const API = `${import.meta.env.BASE_URL}api`;
// Picks go out in batches: a few seconds after the first one, then at most once a minute.
const FIRST_DELAY = 3_000;
const MIN_GAP = 60_000;
const TIMEOUT = 8_000;
const MAX_BACKOFF = 15 * 60_000;
// Survives reloads, so a struggling server isn't hit again by every refresh.
const RETRY_KEY = "uratuj.voteRetryAt";

function voterId() {
  let id = localStorage.getItem("uratuj.voter");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("uratuj.voter", id);
  }
  return id;
}

const retryAt = () => Number(localStorage.getItem(RETRY_KEY)) || 0;

const pendingVotes = (votes: Picks, sent: Picks) =>
  Object.entries(votes)
    .filter(([year, key]) => sent[Number(year)] !== key)
    .map(([year, key]) => ({ year: Number(year), key }));

// Picks live in localStorage; `sent` remembers which ones the server has, so failed votes retry later.
export function useVotes(picks: Picks, sizes: PickSizes) {
  const votes = useMemo<Picks>(
    () => Object.fromEntries(Object.entries(picks).map(([year, id]) => [year, voteKey(id, sizes[Number(year)])])),
    [picks, sizes],
  );
  // `base` is what the server had of ours when the stats were taken; anything since is added locally.
  const [stats, setStats] = useState<{ votes: Stats; base: Picks; ranking: Ranking } | null>();
  const [session, setSession] = useState(0);
  const [sent, setSent] = useStored<Picks>("uratuj.sent", {});
  const [attempt, setAttempt] = useState(0);
  const current = useRef({ votes, sent, sending: false, failures: 0, nextAt: 0, gen: 0 });
  current.current.votes = votes;
  current.current.sent = sent;

  const restart = () => {
    setStats(undefined);
    setSession((n) => n + 1);
  };

  useEffect(() => {
    let ignore = false;
    fetch(`${API}/stats`, { signal: AbortSignal.timeout(TIMEOUT) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: StatsResponse | null) => {
        if (ignore) return;
        // Local votes change the percentages but never the song numbers in a running game.
        setStats(
          data?.years ? { votes: fromResponse(data), base: current.current.sent, ranking: rankSongs(data.years) } : null,
        );
      })
      .catch(() => {
        if (!ignore) setStats(null);
      });
    return () => {
      ignore = true;
    };
  }, [session]);

  const send = useCallback(
    async (keepalive = false) => {
      const c = current.current;
      const pending = pendingVotes(c.votes, c.sent);
      if (pending.length === 0 || c.sending) return;
      c.sending = true;
      const gen = c.gen;
      const markSent = () => {
        // Picks imported while the request was in flight already count as sent.
        if (current.current.gen !== gen) return;
        setSent((s) => ({ ...s, ...Object.fromEntries(pending.map((v) => [v.year, v.key])) }));
      };
      try {
        const res = await fetch(`${API}/votes`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voterId: voterId(), votes: pending.map(({ year, key }) => ({ year, ...parseVote(key) })) }),
          keepalive,
          signal: AbortSignal.timeout(TIMEOUT),
        });
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
          // A rejected vote would be rejected again, so it counts as done.
          c.failures = 0;
          c.nextAt = Date.now() + MIN_GAP;
          markSent();
        } else {
          backOff(c, Number(res.headers.get("retry-after")) * 1000);
        }
      } catch {
        // Offline, timed out or no server at all (e.g. a static mirror): the game goes on without stats.
        backOff(c, 0);
      } finally {
        c.sending = false;
        setAttempt((n) => n + 1);
      }
    },
    [setSent],
  );

  useEffect(() => {
    if (pendingVotes(votes, sent).length === 0) return;
    const wait = Math.max(FIRST_DELAY, current.current.nextAt - Date.now(), retryAt() - Date.now());
    const timer = setTimeout(() => void send(), wait);
    return () => clearTimeout(timer);
  }, [votes, sent, attempt, send]);

  useEffect(() => {
    // Leaving the tab may be the last chance to send, so it skips the minute gap but not a backoff.
    const onHide = () => {
      if (document.visibilityState === "hidden" && Date.now() >= retryAt()) void send(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [send]);

  // Imported picks are already in the global stats from the device that shared the tape.
  const adopt = useCallback((imported: Picks) => {
    current.current.gen += 1;
    setSent((s) => ({ ...s, ...imported }));
    setStats((s) => (s ? { ...s, base: { ...s.base, ...imported } } : s));
  }, [setSent]);

  const shown = useMemo(() => (stats ? withUnsent(stats.votes, votes, stats.base) : null), [stats, votes]);
  return { stats: shown, ranking: stats?.ranking, loading: stats === undefined, adopt, restart };
}

function backOff(c: { failures: number }, serverWait: number) {
  c.failures += 1;
  const wait = serverWait > 0 ? serverWait : 30_000 * 2 ** (c.failures - 1);
  // Jitter spreads out clients that all failed at the same moment.
  const jittered = Math.min(MAX_BACKOFF, wait) * (0.8 + Math.random() * 0.4);
  localStorage.setItem(RETRY_KEY, String(Date.now() + jittered));
}
