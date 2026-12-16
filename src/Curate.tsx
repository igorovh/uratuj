import { useEffect, useMemo, useRef, useState } from "react";
import type { Picks, Settings } from "./App";
import type { Player } from "./audio";
import { YEARS, songsFor } from "./data";
import { Game } from "./Game";

type Saved = { target: number; picks: Record<string, string[]> };

type Props = {
  settings: Settings;
  theme: "light" | "dark";
  setSettings: (s: Settings) => void;
  player: Player;
  onExit: () => void;
};

// Working mode of the game: the normal year view, but every song can be marked for the shortened list.
export function Curate({ settings, theme, setSettings, player, onExit }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [year, setYear] = useState<number | null>(() => {
    const stored = Number(localStorage.getItem("uratuj.curate.year"));
    return YEARS.includes(stored) ? stored : null;
  });
  const [picks, setPicks] = useState<Record<number, string[]>>({});
  const [target, setTarget] = useState(10);
  const [saveError, setSaveError] = useState(false);
  const picksRef = useRef(picks);
  const targetRef = useRef(target);
  const chain = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    fetch("/api/curate")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Saved>;
      })
      .then((data) => {
        if (cancelled) return;
        const next: Record<number, string[]> = {};
        for (const [key, ids] of Object.entries(data.picks ?? {})) {
          const y = Number(key);
          if (YEARS.includes(y) && Array.isArray(ids) && ids.length) {
            next[y] = ids.filter((id) => typeof id === "string");
          }
        }
        const nextTarget = Number.isInteger(data.target) && data.target >= 1 && data.target <= 20 ? data.target : 10;
        picksRef.current = next;
        targetRef.current = nextTarget;
        setPicks(next);
        setTarget(nextTarget);
        setYear((current) => {
          if (current !== null) return current;
          const chosen = YEARS.find((y) => (next[y]?.length ?? 0) < nextTarget) ?? YEARS[0];
          localStorage.setItem("uratuj.curate.year", String(chosen));
          return chosen;
        });
        setLoaded(true);
      })
      .catch((error) => {
        console.error(error);
        if (cancelled) return;
        setSaveError(true);
        setYear((current) => current ?? YEARS[0]);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const queueSave = (payload: Saved) => {
    chain.current = chain.current
      .catch(() => {})
      .then(async () => {
        const res = await fetch("/api/curate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setSaveError(false);
      })
      .catch((error) => {
        console.error(error);
        setSaveError(true);
      });
  };

  const toggle = (id: string) => {
    if (year === null) return;
    const previous = picksRef.current;
    const list = previous[year] ?? [];
    const nextList = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
    const order = new Map(songsFor(year).map((song, index) => [song.id, index]));
    nextList.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    const next = { ...previous };
    if (nextList.length) next[year] = nextList;
    else delete next[year];
    picksRef.current = next;
    setPicks(next);
    queueSave({ target: targetRef.current, picks: Object.fromEntries(Object.entries(next)) });
  };

  const jump = (next: number) => {
    player.stop();
    setYear(next);
    localStorage.setItem("uratuj.curate.year", String(next));
  };

  const markers = useMemo<Picks>(() => {
    const out: Picks = {};
    for (const [key, ids] of Object.entries(picks)) {
      if (ids.length) out[Number(key)] = ids[0];
    }
    return out;
  }, [picks]);

  if (!loaded || year === null) {
    return (
      <div className="page">
        <p className="status">Wczytuję krótką listę…</p>
      </div>
    );
  }

  const index = YEARS.indexOf(year);
  return (
    <Game
      key={year}
      year={year}
      picks={markers}
      settings={settings}
      theme={theme}
      setSettings={setSettings}
      player={player}
      chat={null}
      curate={{ selected: new Set(picks[year] ?? []), target, saveError, onToggle: toggle }}
      onPick={() => {}}
      onPrev={index > 0 ? () => jump(YEARS[index - 1]) : undefined}
      onNext={() => jump(index < YEARS.length - 1 ? YEARS[index + 1] : year)}
      onJump={jump}
      onSummary={onExit}
      onExit={onExit}
    />
  );
}
