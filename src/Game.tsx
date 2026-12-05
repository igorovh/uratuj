import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Picks, Settings } from "./App";
import type { Player } from "./audio";
import { YEARS, findSong, songsFor } from "./data";
import { SongCard } from "./SongCard";
import { PlayerBar } from "./PlayerBar";
import { ThemeToggle } from "./ThemeToggle";
import type { YearStats } from "./votes";

const INTRO_MS = 1100;
const SNIPPET_MS = 6000;
const FAST_FORWARD_MS = 350;
const CASCADE_MS = 40;
const LOSE_STEP_MS = 40;

// Swaps the year inside a view transition; the page turn itself lives in styles.css.
function turnPage(direction: "next" | "prev", go: () => void) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return go();
  document.documentElement.dataset.turn = direction;
  document.startViewTransition(() => flushSync(go));
}

// "z N osób" takes the genitive: "osoby" for 1, "osób" for every other count.
const people = (n: number) => (n === 1 ? "osoby" : "osób");

type Props = {
  year: number;
  picks: Picks;
  stats?: YearStats;
  settings: Settings;
  theme: "light" | "dark";
  setSettings: (s: Settings) => void;
  player: Player;
  onPick: (id: string) => void;
  onPrev?: () => void;
  onNext: () => void;
  onJump: (year: number) => void;
  onExit: () => void;
};

export function Game(props: Props) {
  const { year, picks, stats, settings, theme, setSettings, player, onPick, onExit } = props;
  const onNext = () => turnPage("next", props.onNext);
  const onPrev = props.onPrev && (() => turnPage("prev", props.onPrev!));
  const onJump = (y: number) => turnPage(y < year ? "prev" : "next", () => props.onJump(y));
  const songs = useMemo(() => songsFor(year, settings.perYear), [year, settings.perYear]);
  const pickedId = picks[year];
  const picked = pickedId ? findSong(pickedId) : undefined;

  // step 0 is the year intro, step n reveals card n, step songs.length + 1 means every card is out.
  const [step, setStep] = useState(() => (settings.fast || pickedId ? songs.length + 1 : 0));
  // Cards from this index on appear together (fast mode, skip, save), so they enter in a cascade.
  const [burstFrom, setBurstFrom] = useState(() => (step === 0 ? songs.length : 0));
  const [savedHere, setSavedHere] = useState(false);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  // The timer reads the player through a ref so playback state changes don't restart the snippet.
  const playerRef = useRef(player);
  playerRef.current = player;
  const revealing = step <= songs.length;
  const index = YEARS.indexOf(year);
  const isLast = index === YEARS.length - 1;

  useEffect(() => {
    if (!revealing || paused) return;
    const delay = step === 0 ? INTRO_MS : holding ? FAST_FORWARD_MS : SNIPPET_MS;
    const timer = setTimeout(() => {
      const next = step + 1;
      setStep(next);
      const song = songs[next - 1];
      if (song) playerRef.current.play(song.id, song.preview);
      else playerRef.current.stop();
    }, delay);
    return () => clearTimeout(timer);
  }, [step, revealing, paused, holding, songs]);

  const finishReveal = () => {
    if (revealing) setBurstFrom(step);
    setStep(songs.length + 1);
    setPaused(false);
  };

  const togglePause = () => {
    if (revealing) {
      if (paused) player.resume();
      else player.pause();
      setPaused(!paused);
    } else if (player.playingId) {
      player.pause();
    } else {
      player.resume();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePause();
      } else if (e.key === "ArrowRight" && pickedId) {
        onNext();
      } else if (e.key === "ArrowLeft" && onPrev) {
        onPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const save = (id: string, preview: string | null) => {
    onPick(id);
    setSavedHere(true);
    finishReveal();
    player.play(id, preview);
  };

  const showShares = Boolean(pickedId && stats?.total);
  const share = (id: string) => (showShares ? (stats!.counts[id] ?? 0) / stats!.total : null);
  const sameChoice = picked && showShares ? Math.round(share(picked.id)! * 100) : null;
  const status = picked
    ? `Uratowane: ${picked.artist}, „${picked.title}”.${
        sameChoice !== null ? ` Tak samo wybrało ${sameChoice}% z ${stats!.total} ${people(stats!.total)}.` : ""
      }`
    : step === 0
      ? "Za chwilę pierwsza piosenka."
      : revealing
        ? `${paused ? "Pauza" : "Słuchasz"}: ${step} z ${songs.length}. Spacja zatrzymuje, przytrzymanie myszki przewija.`
        : "Którą ratujesz? Kliknij okładkę, żeby posłuchać jeszcze raz.";
  const savedIndex = songs.findIndex((s) => s.id === pickedId);

  return (
    <div
      className="page game"
      data-just-saved={savedHere}
      onPointerDown={(e) => {
        if (e.button === 0 && revealing && !(e.target as HTMLElement).closest("button, input, label")) {
          setHolding(true);
        }
      }}
      onPointerUp={() => setHolding(false)}
      onPointerCancel={() => setHolding(false)}
      onPointerLeave={() => setHolding(false)}
    >
      <header className="game-bar">
        <button className="icon-btn" onClick={onExit} aria-label="Wróć do menu" title="Menu">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <PlayerBar
          player={player}
          volume={settings.volume}
          onVolume={(volume) => setSettings({ ...settings, volume })}
        />
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={settings.fast}
            onChange={(e) => {
              setSettings({ ...settings, fast: e.target.checked });
              if (e.target.checked && revealing) {
                finishReveal();
                player.stop();
              }
            }}
          />
          <span className="switch-track" aria-hidden="true" />
          Szybki tryb
        </label>
        <ThemeToggle theme={theme} onChange={(t) => setSettings({ ...settings, theme: t })} />
      </header>

      <div className="year-head">
        <p className="year-count">
          Rok {index + 1} z {YEARS.length}
        </p>
        <h1 className="year">
          {year}
        </h1>
        <p className="status" aria-live="polite">
          {status}
        </p>
      </div>

      {songs.length === 0 ? (
        <p className="empty">Na ten rok nie mamy jeszcze piosenek.</p>
      ) : (
        <ol className="cards" data-count={songs.length}>
          {songs.map((song, i) => (
            <SongCard
              key={song.id}
              song={song}
              catalog={`SX-${year}/${String(i + 1).padStart(2, "0")}`}
              style={
                {
                  "--i": i,
                  "--enter": `${Math.max(0, i - burstFrom) * CASCADE_MS}ms`,
                  "--lose": `${Math.abs(i - savedIndex) * LOSE_STEP_MS}ms`,
                } as CSSProperties
              }
              shown={i < step}
              current={revealing && i === step - 1}
              playing={player.playingId === song.id}
              share={share(song.id)}
              state={!pickedId ? "open" : pickedId === song.id ? "saved" : "lost"}
              onPlay={() => {
                if (revealing) finishReveal();
                player.toggle(song.id, song.preview);
              }}
              onSave={() => save(song.id, song.preview)}
            />
          ))}
        </ol>
      )}

      <footer className="game-foot">
        <button className="btn btn-small" onClick={onPrev} disabled={!onPrev}>
          ← {onPrev ? YEARS[index - 1] : "Początek"}
        </button>
        <ol className="ruler" aria-label="Przejdź do roku">
          {YEARS.map((y) => (
            <li key={y}>
              <button
                className="ruler-tick"
                data-saved={Boolean(picks[y])}
                data-decade={y % 10 === 0}
                aria-current={y === year ? "true" : undefined}
                aria-label={`${y}${picks[y] ? ", uratowane" : ""}`}
                title={String(y)}
                onClick={() => onJump(y)}
              />
            </li>
          ))}
        </ol>
        <button className="btn btn-small btn-primary" onClick={onNext} disabled={!pickedId}>
          {isLast ? "Moja kaseta" : `${YEARS[index + 1]} →`}
        </button>
      </footer>
    </div>
  );
}
