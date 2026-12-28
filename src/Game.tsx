import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Picks, Settings } from "./App";
import { type Player, canPlay } from "./audio";
import { type Song, YEARS, findSong, songsFor } from "./data";
import { VideoSlot } from "./VideoSlot";
import { siApplemusic, siYoutube } from "simple-icons";
import { SongRow } from "./SongCard";
import { StreamingLinks } from "./Streaming";
import { PlayerBar } from "./PlayerBar";
import { ThemeToggle } from "./ThemeToggle";
import { HelpTip } from "./HelpTip";
import { type Stats, yearStats } from "./voteStats";
import type { ChatSession } from "./useChat";
import { useChatRound } from "./useChatRound";
import { ChatBar } from "./ChatBar";

const INTRO_MS = 1100;
// Songs without a preview, or a preview the browser refused to autoplay, still move on.
const NO_AUDIO_MS = 6000;
const SOURCES = [
  { source: "youtube", label: "YouTube", icon: siYoutube },
  { source: "apple", label: "Apple Music", icon: siApplemusic },
] as const;

function YearCounter({ year, previous }: { year: number; previous?: number }) {
  const from = previous?.toString();
  return (
    <h1 className="year" aria-label={String(year)}>
      {String(year).split("").map((digit, i) => (
        <span key={i} aria-hidden="true" data-from={from?.[i]} data-roll={digit !== from?.[i]}>
          {digit}
        </span>
      ))}
    </h1>
  );
}

// "z N osób" takes the genitive: "osoby" for 1, "osób" for every other count.
const people = (n: number) => (n === 1 ? "osoby" : "osób");

export type CurateMode = {
  selected: ReadonlySet<string>;
  target: number;
  saveError?: boolean;
  onToggle: (id: string) => void;
};

type Props = {
  year: number;
  previousYear?: number;
  picks: Picks;
  stats?: Stats | null;
  settings: Settings;
  theme: "light" | "dark";
  setSettings: (s: Settings) => void;
  player: Player;
  chat: ChatSession | null;
  curate?: CurateMode;
  onPick: (id: string) => void;
  onJump: (year: number) => void;
  onSummary: () => void;
  onExit: () => void;
};

type Target = number | "summary";

export function Game(props: Props) {
  const { year, previousYear, picks, settings, theme, setSettings, player, chat, curate, onPick, onExit } = props;
  const go = (target: Target) => {
    if (target !== "summary") return props.onJump(target);
    if (curate) return onExit();
    props.onSummary();
  };
  // The timeline can be several screens below the year on phones.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [year]);
  const pickedId = curate ? undefined : picks[year];
  // A song saved in a longer version stays listed for the whole visit, even after switching to another one.
  const [savedBefore] = useState(pickedId);
  const size = curate ? undefined : settings.size;
  const songs = useMemo(() => songsFor(year, size, savedBefore), [year, size, savedBefore]);
  const stats = useMemo(
    () => yearStats(props.stats ?? null, year, songs.map((s) => s.id), size),
    [props.stats, year, songs, size],
  );
  const picked = pickedId ? findSong(pickedId) : undefined;

  const allShown = () => songs.map(() => true);
  // Which songs are uncovered; clicking a hidden one uncovers only that one.
  const [revealed, setRevealed] = useState<boolean[]>(() =>
    settings.fast || pickedId || Boolean(curate?.selected.size) ? allShown() : songs.map(() => false),
  );
  // Song the automatic reveal is on; -1 during the year intro.
  const [current, setCurrent] = useState(-1);
  // Stagger only songs revealed together. A single tap should always respond immediately.
  const [burst, setBurst] = useState(() => revealed.flatMap((shown, i) => (shown ? [i] : [])));
  const [paused, setPaused] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  // Where the player tried to go without saving a song; asks before leaving the year.
  const [pending, setPending] = useState<Target | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The timer reads the player through a ref so playback state changes don't restart the snippet.
  const playerRef = useRef(player);
  playerRef.current = player;
  const shownCount = revealed.filter(Boolean).length;
  // A year saved on arrival or during the reveal doesn't reopen the vote.
  const round = useChatRound(chat, songs.length, revealed, shownCount === songs.length && !pickedId);
  const revealing = shownCount < songs.length;
  const index = YEARS.indexOf(year);
  const isLast = index === YEARS.length - 1;
  const nextTarget: Target = isLast ? "summary" : YEARS[index + 1];

  const navigate = (target: Target) => (curate || pickedId ? go(target) : setPending(target));

  // Pausing or playing in YouTube's own controls holds or resumes the reveal, like the pause button.
  useEffect(() => {
    const el = player.element;
    const onUserPause = () => setPaused(true);
    const onUserPlay = () => setPaused(false);
    el.addEventListener("userpause", onUserPause);
    el.addEventListener("userplay", onUserPlay);
    return () => {
      el.removeEventListener("userpause", onUserPause);
      el.removeEventListener("userplay", onUserPlay);
    };
  }, [player.element]);

  // Most songs play from YouTube, so the player loads with the year instead of on the first click.
  useEffect(() => player.video.warmUp(), [player.video]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pending !== null && !dialog.open) dialog.showModal();
    if (pending === null && dialog.open) dialog.close();
  }, [pending]);


  const reveal = (i: number) => {
    setRevealed((r) => r.map((v, j) => v || j === i));
    setCurrent(i);
    setPaused(false);
    setFocusId(songs[i].id);
    playerRef.current.play(songs[i], true);
  };
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  // The next hidden song after `from`, wrapping round to fill the gaps; -1 when none are left.
  const nextHidden = (from: number) => {
    for (let k = 1; k <= songs.length; k++) {
      const j = (from + k) % songs.length;
      if (!revealed[j]) return j;
    }
    return -1;
  };
  const nextHiddenRef = useRef(nextHidden);
  nextHiddenRef.current = nextHidden;

  // Each song plays its whole preview, and the next hidden one starts as soon as it ends.
  useEffect(() => {
    if (!revealing || paused) return;
    if (current === -1) {
      const timer = setTimeout(() => revealRef.current(nextHiddenRef.current(-1)), INTRO_MS);
      return () => clearTimeout(timer);
    }
    const onEnded = () => {
      const j = nextHiddenRef.current(current);
      if (j === -1) playerRef.current.stop();
      else revealRef.current(j);
    };
    const el = playerRef.current.element;
    el.addEventListener("ended", onEnded);
    // A preview paused by the listener waits; one the browser never started moves on.
    const fallback = setTimeout(() => {
      if (!songs[current] || !canPlay(songs[current]) || (el.paused && el.currentTime === 0)) onEnded();
    }, NO_AUDIO_MS);
    return () => {
      el.removeEventListener("ended", onEnded);
      clearTimeout(fallback);
    };
  }, [current, revealing, paused, songs]);

  const finishReveal = () => {
    if (revealing) setBurst(revealed.flatMap((shown, i) => (shown ? [] : [i])));
    setRevealed(allShown());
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
      if (e.target instanceof HTMLInputElement || pending !== null) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePause();
      } else if (e.key === "ArrowRight") {
        navigate(nextTarget);
      } else if (e.key === "ArrowLeft" && index > 0) {
        navigate(YEARS[index - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Saving keeps the player in the year, so the shares show up right away.
  const save = (song: Song) => {
    onPick(song.id);
    // The pick settles the year, so the chat stops voting; the streamer can reopen it.
    round.stop();
    setFocusId(song.id);
    finishReveal();
    if (player.loadedId !== song.id) player.play(song);
  };

  const showShares = Boolean(pickedId && stats.total);
  const share = (id: string) => (showShares ? (stats.counts[id] ?? 0) / stats.total : null);
  const sameChoice = picked && showShares ? Math.round(share(picked.id)! * 100) : null;
  const status = curate
    ? `${revealing ? `${paused ? "Pauza. " : ""}Odkryte: ${shownCount} z ${songs.length}. ` : ""}Wybrano: ${curate.selected.size} z ${songs.length}.${
        curate.selected.size === curate.target ? " Cel osiągnięty." : ` Cel: ${curate.target}.`
      }${curate.saveError ? " Nie zapisano zmian." : ""}`
    : picked
      ? `Uratowane: ${picked.artist}, „${picked.title}”.${
          sameChoice !== null ? ` Tak samo wybrało ${sameChoice}% z ${stats.total} ${people(stats.total)}.` : ""
        }`
      : shownCount === 0
        ? "Za chwilę pierwsza piosenka."
        : revealing
          ? `${paused ? "Pauza. " : ""}Odkryte: ${shownCount} z ${songs.length}.`
          : "Którą ratujesz? Kliknij okładkę, żeby posłuchać jeszcze raz.";
  const focus =
    songs.find((s) => s.id === focusId) ?? picked ?? (current >= 0 ? songs[current] : revealing ? undefined : songs[0]);
  const focusPlaying = Boolean(focus) && player.playingId === focus?.id;
  const focusIndex = focus ? songs.indexOf(focus) : -1;

  const playAt = (i: number) => {
    setFocusId(songs[i].id);
    player.play(songs[i]);
  };

  // Next reveals a hidden song; otherwise both directions just play a revealed one and hold the reveal.
  const goNext = () => {
    const i = focusIndex + 1;
    if (i >= songs.length) return;
    if (!revealed[i]) return reveal(i);
    if (revealing) {
        setPaused(true);
    }
    playAt(i);
  };

  const goPrev = () => {
    const i = focusIndex - 1;
    if (i < 0) return;
    if (!revealed[i]) return reveal(i);
    if (revealing) {
        setPaused(true);
    }
    playAt(i);
  };

  const onPlayPause = () => {
    if (!revealing && !player.loadedId && focus) return playAt(focusIndex);
    togglePause();
  };
  const showPause = revealing ? !paused : focusPlaying;
  const showVotes = Boolean(chat) && (round.status !== "idle" || round.votes > 0);
  const chatPick = round.leaders.length === 1 ? round.leaders[0] : -1;
  const chatTie = round.leaders.length > 1;
  // A saved song from outside the top can add one row, hence the spare place in each step.
  const rowSize = songs.length <= 6 ? "huge" : songs.length <= 11 ? "large" : songs.length <= 16 ? "medium" : undefined;
  const half = rowSize === "huge" ? songs.length : Math.ceil(songs.length / 2);
  const sides = [songs.slice(0, half), songs.slice(half)].filter((side) => side.length > 0);
  const secondSide = burst.findIndex((i) => i >= half);

  return (
    <div className="page game" data-chat={Boolean(chat)} data-backward={year < (previousYear ?? year)}>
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
          <YearCounter year={year} previous={previousYear} />
          <div className="head-text">
            <p className="status" aria-live="polite">
              {status}
            </p>
          </div>
          <HelpTip />
        </div>

        <section className="spotlight" aria-label="Wybrana piosenka">
          {focus ? (
            <>
              {/* YouTube asks for its player to be visible and uncovered, so the video replaces the cover. */}
              {player.source === "youtube" && player.loadedId === focus.id ? (
                <VideoSlot clip={player.video} className="spot-cover" />
              ) : (
                <button
                  type="button"
                  className="spot-cover"
                  onClick={() => player.toggle(focus)}
                  aria-pressed={focusPlaying}
                  aria-label={`${focusPlaying ? "Zatrzymaj" : "Posłuchaj"}: ${focus.artist}, ${focus.title}`}
                  disabled={!canPlay(focus)}
                >
                  {focus.art ? (
                    <img key={focus.id} src={focus.art} alt="" width={600} height={600} fetchPriority="high" />
                  ) : (
                    <span className="spot-fallback">{focus.artist}</span>
                  )}
                  <span className="spot-play" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      {focusPlaying ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
                    </svg>
                  </span>
                </button>
              )}
              <div className="spot-text" key={focus.id} data-saved={focus.id === pickedId}>
                <h2 className="spot-title">{focus.title}</h2>
                <p className="spot-artist">{focus.artist}</p>
              </div>
              <div className="reveal-controls" role="group" aria-label="Sterowanie piosenkami">
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={goPrev}
                  disabled={focusIndex <= 0}
                  aria-label="Poprzednia piosenka"
                  title="Poprzednia piosenka"
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 4L9 12l10 8zM5 4h3v16H5z" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={onPlayPause}
                  aria-label={showPause ? "Pauza" : "Odtwórz"}
                  title={showPause ? "Pauza" : "Odtwórz"}
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    {showPause ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
                  </svg>
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={goNext}
                  disabled={focusIndex >= songs.length - 1}
                  aria-label="Następna piosenka"
                  title="Następna piosenka"
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 4l10 8-10 8zM16 4h3v16h-3z" />
                  </svg>
                </button>
                {/* A source the song doesn't have is greyed out; the one that actually plays is marked. */}
                <div className="source-toggle" role="group" aria-label="Źródło dźwięku">
                  <span>Źródło</span>
                  {SOURCES.map(({ source, label, icon }) => {
                    const has = (s: "youtube" | "apple") => (s === "youtube" ? Boolean(focus.youtube) : Boolean(focus.preview));
                    const wanted = settings.source ?? "youtube";
                    const plays = has(wanted) ? wanted : wanted === "youtube" ? "apple" : "youtube";
                    return (
                      <button
                        key={source}
                        type="button"
                        className="btn btn-icon"
                        aria-pressed={plays === source}
                        disabled={!has(source)}
                        aria-label={has(source) ? `Źródło: ${label}` : `${label}: brak tej piosenki`}
                        title={has(source) ? label : `${label}: brak tej piosenki`}
                        onClick={() => {
                          setSettings({ ...settings, source });
                          player.prefer(source);
                        }}
                      >
                        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                          <path d={icon.path} />
                        </svg>
                      </button>
                    );
                  })}
                </div>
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
            </>
          ) : (
            <div className="spot-cover spot-waiting">
              <div className="record-disc" aria-hidden="true" />
              <div className="record-sheen" aria-hidden="true" />
              <span className="record-label">
                <span>Piosenka</span>
                <span className="record-hole" />
                <strong className="num">1 z {songs.length}</strong>
              </span>
            </div>
          )}
        </section>

        {songs.length === 0 ? (
          <p className="empty">Na ten rok nie mamy jeszcze piosenek.</p>
        ) : (
          <div className="tracklist" data-size={rowSize} style={{ "--rows": half } as CSSProperties}>
            {sides.map((side, s) => (
              <section key={s} className="side" aria-label={s === 0 ? `Piosenki 1–${half}` : `Piosenki ${half + 1}–${songs.length}`}>
                <ol className="rows" start={s * half + 1}>
                  {side.map((song, j) => {
                    const i = s * half + j;
                    const order = burst.indexOf(i);
                    const step = s && secondSide > 0 ? order - secondSide + 1.5 : order;
                    return (
                      <SongRow
                        key={song.id}
                        song={song}
                        number={i + 1}
                        style={{
                          "--step": revealed[i] ? Math.max(0, step) : j + s * 1.5,
                          "--index": revealed[i] ? Math.max(0, order) : i,
                        } as CSSProperties}
                        shown={revealed[i]}
                        bigArt={Boolean(rowSize)}
                        current={revealing && i === current}
                        focused={focus?.id === song.id}
                        playing={player.playingId === song.id}
                        share={share(song.id)}
                        state={
                          curate
                            ? curate.selected.has(song.id)
                              ? "saved"
                              : "open"
                            : !pickedId
                              ? "open"
                              : pickedId === song.id
                                ? "saved"
                                : "lost"
                        }
                        savedTag={curate ? "wybrana" : undefined}
                        onToggle={curate ? () => curate.onToggle(song.id) : undefined}
                        votes={
                          showVotes
                            ? {
                                count: round.counts[i],
                                share: round.votes ? round.counts[i] / round.votes : 0,
                                lead: round.leaders.includes(i),
                              }
                            : undefined
                        }
                        onPlay={() => {
                          // Listening again mid-reveal pauses the reveal instead of skipping to the end.
                          if (revealing) setPaused(true);
                          setFocusId(song.id);
                          if (canPlay(song)) player.toggle(song);
                        }}
                        onReveal={() => reveal(i)}
                      />
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}

        {focus && (
          <div className="spot-actions">
            {revealing && (
              <button type="button" className="btn btn-quiet show-all" onClick={finishReveal}>
                Pokaż wszystkie
              </button>
            )}
            {curate ? (
              <>
                <button
                  type="button"
                  className={curate.selected.has(focus.id) ? "btn" : "btn btn-primary"}
                  aria-pressed={curate.selected.has(focus.id)}
                  aria-label={`${curate.selected.has(focus.id) ? "Usuń z krótkiej listy" : "Zaznacz do krótkiej listy"}: ${focus.artist}, ${focus.title}`}
                  title={curate.selected.has(focus.id) ? "Kliknij, żeby usunąć" : "Dodaj do skróconej listy"}
                  onClick={() => curate.onToggle(focus.id)}
                >
                  {curate.selected.has(focus.id) ? "Zaznaczona ✓" : "Zaznacz do skróconej"}
                </button>
                {isLast ? (
                  <button type="button" className="btn" onClick={onExit}>
                    Wróć do menu
                  </button>
                ) : (
                  <button type="button" className="btn" onClick={() => go(nextTarget)}>
                    Przejdź do {nextTarget}
                  </button>
                )}
              </>
            ) : (
              <>
                {chatPick >= 0 && songs[chatPick].id !== pickedId && (
                  <button
                    type="button"
                    className="btn btn-chat"
                    aria-label={`Uratuj wybór czatu: ${songs[chatPick].artist}, ${songs[chatPick].title}`}
                    title={`${songs[chatPick].artist}, „${songs[chatPick].title}”`}
                    onClick={() => save(songs[chatPick])}
                  >
                    {`Uratuj wybór czatu: nr ${chatPick + 1}`}
                  </button>
                )}
                {chatTie && !pickedId && (
                  <button type="button" className="btn" disabled>
                    Remis na czacie
                  </button>
                )}
                {pickedId && focus.id !== pickedId && (
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Uratuj jednak: ${focus.artist}, ${focus.title}`}
                    onClick={() => save(focus)}
                  >
                    Uratuj jednak tę
                  </button>
                )}
                {pickedId ? (
                  <button type="button" className="btn btn-primary" onClick={() => go(nextTarget)}>
                    {isLast ? "Zobacz kasetę" : `Przejdź do ${nextTarget}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    aria-label={`Uratuj: ${focus.artist}, ${focus.title}`}
                    onClick={() => save(focus)}
                  >
                    Uratuj tę piosenkę
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {chat && <ChatBar chat={chat} round={round} saved={Boolean(pickedId)} />}

        <nav className="timeline" aria-label="Lata" style={{ "--jump": (previousYear ?? year) - year } as CSSProperties}>
          <ol>
            {YEARS.map((y) => (
              <li key={y}>
                <button
                  type="button"
                  className="tick"
                  data-saved={Boolean(picks[y])}
                  data-decade={y % 10 === 0}
                  aria-current={y === year ? "page" : undefined}
                  aria-label={`${y}${picks[y] ? (curate ? ", wybrane" : ", uratowane") : ""}`}
                  title={String(y)}
                  onClick={() => y !== year && navigate(y)}
                >
                  {(y % 10 === 0 || y === year) && <span className="tick-label">{y}</span>}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </main>

      <dialog ref={dialogRef} className="confirm" onClose={() => setPending(null)} aria-labelledby="confirm-title">
        <h2 id="confirm-title">Nie wybrano piosenki z {year}</h2>
        <p>Możesz przejść dalej i wrócić do tego roku później.</p>
        <div className="confirm-actions">
          <button type="button" className="btn" autoFocus onClick={() => setPending(null)}>
            Zostań przy {year}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const target = pending;
              setPending(null);
              if (target !== null) go(target);
            }}
          >
            Przejdź bez wyboru
          </button>
        </div>
      </dialog>
    </div>
  );
}
