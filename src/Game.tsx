import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Picks, Settings } from "./App";
import type { Player } from "./audio";
import { YEARS, findSong, songsFor } from "./data";
import { SongRow } from "./SongCard";
import { YearGrid } from "./YearGrid";
import { StreamingLinks } from "./Streaming";
import { PlayerBar } from "./PlayerBar";
import { ThemeToggle } from "./ThemeToggle";
import type { YearStats } from "./votes";

const INTRO_MS = 1100;
const SNIPPET_MS = 6000;
const FAST_FORWARD_MS = 350;
const CASCADE_MS = 40;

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
  const songs = useMemo(() => songsFor(year), [year]);
  const pickedId = picks[year];
  const picked = pickedId ? findSong(pickedId) : undefined;

  // step 0 is the year intro, step n reveals card n, step songs.length + 1 means every card is out.
  const [step, setStep] = useState(() => (settings.fast || pickedId ? songs.length + 1 : 0));
  // Cards from this index on appear together (fast mode, skip, save), so they enter in a cascade.
  const [burstFrom, setBurstFrom] = useState(() => (step === 0 ? songs.length : 0));
  const [savedHere, setSavedHere] = useState(false);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [choosingYear, setChoosingYear] = useState(false);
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
      if (song) {
        setFocusId(song.id);
        playerRef.current.play(song.id, song.preview);
      }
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
      } else if (e.key === "ArrowRight") {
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
    setFocusId(id);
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
  const focus =
    songs.find((s) => s.id === focusId) ?? picked ?? (step >= 1 ? songs[revealing ? step - 1 : 0] : undefined);
  const focusPlaying = Boolean(focus) && player.playingId === focus?.id;
  const half = Math.ceil(songs.length / 2);
  const sides = [songs.slice(0, half), songs.slice(half)];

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
      <header className="topbar">
        <button type="button" className="btn btn-text" onClick={onExit}>
          Menu
        </button>
        <p className="folio">
          Rok {index + 1} z {YEARS.length}
        </p>
        <div className="topbar-end">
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
        </div>
      </header>

      <main className="year-sheet">
        <div className="year-head">
          <h1 className="year">{year}</h1>
          <p className="status" aria-live="polite">
            {status}
          </p>
        </div>

        <section className="spotlight" aria-label="Wybrana piosenka">
          {focus ? (
            <>
              <button
                type="button"
                className="spot-cover"
                onClick={() => player.toggle(focus.id, focus.preview)}
                aria-pressed={focusPlaying}
                aria-label={`${focusPlaying ? "Zatrzymaj" : "Posłuchaj"}: ${focus.artist}, ${focus.title}`}
                disabled={!focus.preview}
              >
                {focus.art ? (
                  <img src={focus.art} alt="" width={600} height={600} fetchPriority="high" />
                ) : (
                  <span className="spot-fallback">{focus.artist}</span>
                )}
                <span className="spot-play" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    {focusPlaying ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
                  </svg>
                </span>
              </button>
              <div className="spot-text">
                <h2 className="spot-title">{focus.title}</h2>
                <p className="spot-artist">{focus.artist}</p>
                {showShares && (
                  <p className="spot-share">
                    Uratowało ją <span className="num">{Math.round(share(focus.id)! * 100)}%</span> osób.
                  </p>
                )}
              </div>
              <PlayerBar
                player={player}
                volume={settings.volume}
                onVolume={(volume) => setSettings({ ...settings, volume })}
                variant="spot"
              />
              <div className="spot-full">
                <span>Cała piosenka</span>
                <StreamingLinks song={focus} />
              </div>
              {focus.id === pickedId ? (
                <button type="button" className="btn btn-saved" aria-pressed="true" disabled>
                  Uratowana
                </button>
              ) : (
                <button
                  type="button"
                  className={pickedId ? "btn" : "btn btn-primary"}
                  aria-label={`Uratuj: ${focus.artist}, ${focus.title}`}
                  onClick={() => save(focus.id, focus.preview)}
                >
                  {pickedId ? "Uratuj tę zamiast" : "Uratuj tę piosenkę"}
                </button>
              )}
            </>
          ) : (
            <div className="spot-cover spot-waiting">
              <span>Piosenka 1 z {songs.length}</span>
            </div>
          )}
        </section>

        {songs.length === 0 ? (
          <p className="empty">Na ten rok nie mamy jeszcze piosenek.</p>
        ) : (
          <div className="tracklist">
            {sides.map((side, s) => (
              <section key={s} className="side" aria-labelledby={`side-${s}`}>
                <h3 className="side-name" id={`side-${s}`}>
                  {s === 0 ? "Strona A" : "Strona B"}
                </h3>
                <ol className="rows" start={s * half + 1}>
                  {side.map((song, j) => {
                    const i = s * half + j;
                    return (
                      <SongRow
                        key={song.id}
                        song={song}
                        number={i + 1}
                        style={{ "--enter": `${Math.max(0, i - burstFrom) * CASCADE_MS}ms` } as CSSProperties}
                        shown={i < step}
                        current={revealing && i === step - 1}
                        focused={focus?.id === song.id}
                        playing={player.playingId === song.id}
                        share={share(song.id)}
                        state={!pickedId ? "open" : pickedId === song.id ? "saved" : "lost"}
                        onPlay={() => {
                          if (revealing) finishReveal();
                          setFocusId(song.id);
                          if (song.preview) player.toggle(song.id, song.preview);
                        }}
                      />
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}

        <nav className="year-nav" aria-label="Lata">
          <button
            type="button"
            className="btn"
            onClick={onPrev}
            disabled={!onPrev}
            aria-label={onPrev ? `Poprzedni rok: ${YEARS[index - 1]}` : undefined}
          >
            <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            {onPrev ? YEARS[index - 1] : "Początek"}
          </button>
          <button
            type="button"
            className="btn btn-text"
            aria-expanded={choosingYear}
            onClick={() => setChoosingYear((v) => !v)}
          >
            Wszystkie lata
          </button>
          <button
            type="button"
            className={pickedId ? "btn btn-primary" : "btn"}
            onClick={onNext}
            aria-label={isLast ? undefined : `Następny rok: ${YEARS[index + 1]}`}
          >
            {isLast ? "Moja kaseta" : YEARS[index + 1]}
            <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </nav>
        {choosingYear && (
          <section className="year-picker" aria-label="Przejdź do roku">
            <YearGrid picks={picks} current={year} onPick={onJump} />
          </section>
        )}
      </main>
    </div>
  );
}
