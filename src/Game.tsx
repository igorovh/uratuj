import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Picks, Settings } from "./App";
import { YearStrip } from "./Archive";
import type { Player } from "./audio";
import { YEARS, findSong, songsFor } from "./data";
import { PAPER_NAME, datelineFor, priceFor, roman, rubricFor } from "./paper";
import { SongCard } from "./SongCard";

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

type Props = {
  year: number;
  picks: Picks;
  settings: Settings;
  setSettings: (s: Settings) => void;
  player: Player;
  onPick: (id: string) => void;
  onPrev?: () => void;
  onNext: () => void;
  onJump: (year: number) => void;
  onExit: () => void;
};

export function Game(props: Props) {
  const { year, picks, settings, setSettings, player, onPick, onExit } = props;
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
  const savedCount = Object.keys(picks).length;
  const list = useRef<HTMLOListElement>(null);

  // On a short screen the next article may be printed below the fold, so bring it up.
  useEffect(() => {
    if (step < 1 || !revealing) return;
    const card = list.current?.children[step - 1] as HTMLElement | undefined;
    const box = card?.getBoundingClientRect();
    const foot = document.querySelector<HTMLElement>(".game-foot")?.offsetHeight ?? 0;
    if (!card || !box || (box.top >= 0 && box.bottom <= innerHeight - foot)) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "instant" });
  }, [step, revealing]);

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

  const status = picked
    ? `Uratowane: ${picked.artist}, „${picked.title}”.`
    : step === 0
      ? "Za chwilę pierwsza piosenka."
      : revealing
        ? `${paused ? "Pauza" : "Słuchasz"}: ${step} z ${songs.length}. Spacja zatrzymuje, przytrzymanie myszki przewija.`
        : "Którą ratujesz? Kliknij okładkę, żeby posłuchać jeszcze raz.";
  const savedIndex = songs.findIndex((s) => s.id === pickedId);
  const dateline = datelineFor(year);

  return (
    <div
      className="page game"
      data-just-saved={savedHere}
      onPointerDown={(e) => {
        if (e.button === 0 && revealing && !(e.target as HTMLElement).closest("button, input, label, a")) {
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
        <p className="bar-title" aria-hidden="true">
          <span className="bar-name">{PAPER_NAME}</span> {year}
        </p>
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
        <label className="volume">
          <span className="visually-hidden">Głośność</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {settings.volume > 0 && <path d="M16 9a4 4 0 010 6" />}
          </svg>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => setSettings({ ...settings, volume: Number(e.target.value) })}
          />
        </label>
      </header>

      <article className="issue">
        <header className="masthead">
          <p className="ear">
            Wydanie
            <strong>
              {index + 1} z {YEARS.length}
            </strong>
          </p>
          <p className="masthead-title">{PAPER_NAME}</p>
          <p className="ear">
            Uratowane
            <strong>
              {savedCount} z {YEARS.length}
            </strong>
          </p>
        </header>
        <p className="dateline">
          <span>Rok {roman(index + 1)}</span>
          <span>{dateline.date}</span>
          <span>
            Nr {dateline.issue} ({year})
          </span>
          <span>Cena {priceFor(year)}</span>
        </p>

        <div className="year-head">
          <h1 className="year">{year}</h1>
          <p className="status" aria-live="polite">
            {status}
          </p>
        </div>

        {songs.length === 0 ? (
          <p className="empty">Na ten rok nie mamy jeszcze piosenek.</p>
        ) : (
          <ol className="articles" data-count={songs.length} ref={list}>
            {songs.map((song, i) => (
              <SongCard
                key={song.id}
                song={song}
                rubric={rubricFor(i)}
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
      </article>

      <footer className="game-foot">
        <button
          className="btn btn-small"
          onClick={onPrev}
          disabled={!onPrev}
          aria-label={onPrev ? `Poprzedni rok: ${YEARS[index - 1]}` : "Początek"}
        >
          <span aria-hidden="true">←</span>{" "}
          <span className="foot-label">{onPrev ? YEARS[index - 1] : "Początek"}</span>
        </button>
        <YearStrip picks={picks} current={year} onPick={onJump} />
        <button className="btn btn-small btn-primary" onClick={onNext} disabled={!pickedId}>
          {isLast ? "Moja kaseta" : YEARS[index + 1]} <span aria-hidden="true">→</span>
        </button>
      </footer>
    </div>
  );
}
