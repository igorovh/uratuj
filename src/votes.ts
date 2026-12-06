import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Picks } from "./App";
import { useStored } from "./storage";

export type YearStats = { total: number; counts: Record<string, number> };
export type Stats = Record<number, YearStats>;

const API = `${import.meta.env.BASE_URL}api`;

function voterId() {
  let id = localStorage.getItem("uratuj.voter");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("uratuj.voter", id);
  }
  return id;
}

// Picks live in localStorage; `sent` remembers which ones the server has, so failed votes retry on the next visit.
export function useVotes(picks: Picks) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [sent, setSent] = useStored<Picks>("uratuj.sent", {});
  const sending = useRef(false);

  useEffect(() => {
    fetch(`${API}/stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setStats(data.years))
      .catch(() => {});
  }, []);

  const sync = useCallback(async () => {
    const pending = Object.entries(picks)
      .filter(([year, songId]) => sent[Number(year)] !== songId)
      .map(([year, songId]) => ({ year: Number(year), songId }));
    if (pending.length === 0 || sending.current) return;
    sending.current = true;
    try {
      const res = await fetch(`${API}/votes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ voterId: voterId(), votes: pending }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setStats(data.years);
      setSent((s) => ({ ...s, ...Object.fromEntries(pending.map((v) => [v.year, v.songId])) }));
    } catch {
      // No server (e.g. a static mirror): the game works without stats.
    } finally {
      sending.current = false;
    }
  }, [picks, sent, setSent]);

  useEffect(() => {
    void sync();
  }, [sync]);

  return useMemo(() => (stats ? withUnsent(stats, picks, sent) : null), [stats, picks, sent]);
}

// Counts picks the server hasn't confirmed yet, so a fresh save shows up in the shares at once.
function withUnsent(stats: Stats, picks: Picks, sent: Picks): Stats {
  const out: Stats = { ...stats };
  for (const [key, songId] of Object.entries(picks)) {
    const year = Number(key);
    const old = sent[year];
    if (old === songId) continue;
    const y = { total: out[year]?.total ?? 0, counts: { ...out[year]?.counts } };
    if (old && (y.counts[old] ?? 0) > 0) {
      y.counts[old] -= 1;
      y.total -= 1;
    }
    y.counts[songId] = (y.counts[songId] ?? 0) + 1;
    y.total += 1;
    out[year] = y;
  }
  return out;
}
