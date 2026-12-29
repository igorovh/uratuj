import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Picks, Settings } from "./App";
import { type Player, canPlay } from "./audio";
import { type Ranking, type Song, YEARS, findSong, songsFor } from "./data";
import { VideoSlot } from "./VideoSlot";
import { siApplemusic, siYoutube } from "simple-icons";
import { SongRow } from "./SongCard";
import { StreamingLinks } from "./Streaming";
import { PlayerBar } from "./PlayerBar";
import { ThemeToggle } from "./ThemeToggle";
import { HelpTip } from "./HelpTip";
import { type Stats, type YearStats, formatShare, winningSong, yearStats } from "./voteStats";
import type { ChatSession } from "./useChat";
import { useChatRound } from "./useChatRound";
import { ChatBar } from "./ChatBar";

const INTRO_MS = 1100;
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

function PickStatus({ picked, winner, stats }: { picked: Song; winner?: Song; stats: YearStats }) {
  const describe = (song: Song) => {
    const count = stats.counts[song.id] ?? 0;
    return `„${song.title}”${stats.total ? ` (${formatShare(count / stats.total)})` : ""}`;
  };
  let result = "Brak danych o głosach graczy.";
  if (winner) result = winner.id === picked.id ? "To też wybór graczy." : `Wybór graczy: ${describe(winner)}`;
  else if (stats.total) result = "Gracze: remis.";
  return (
    <>
      Twój wybór: {describe(picked)}
      <br />
      {result}
    </>
  );
}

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
  ranking?: Ranking;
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
  const songs = useMemo(() => songsFor(year, size, savedBefore, props.ranking), [year, size, savedBefore, props.ranking]);
  const songIds = useMemo(() => songs.map((song) => song.id), [songs]);
  const stats = useMemo(
    () => yearStats(props.stats ?? null, year, songIds, size),
    [props.stats, year, songIds, size],
  );
  const picked = pickedId ? findSong(pickedId) : undefined;
  const winnerId = picked ? winningSong(songIds, stats.counts) : null;
  const winner = winnerId ? findSong(winnerId) : undefined;
  const pendingWinner = useRef(false);

  const allShown = () => songs.map(() => true);
  // Which songs are uncovered; clicking a hidden one uncovers only that one.
  const [revealed, setRevealed] = useState<boolean[]>(() =>
    settings.fast || pickedId || Boolean(curate?.selected.size) ? allShown() : songs.map(() => false),
  );
  const [introPaused, setIntroPaused] = useState(false);
  // Stagger only songs revealed together. A single tap should always respond immediately.
  const [burst, setBurst] = useState(() => revealed.flatMap((shown, i) => (shown ? [i] : [])));
  const [focusId, setFocusId] = useState<string | null>(null);
  // Where the player tried to go without saving a song; asks before leaving the year.
  const [pending, setPending] = useState<Target | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const shownCount = revealed.filter(Boolean).length;
  // A year saved on arrival or during the reveal doesn't reopen the vote.
  const round = useChatRound(chat, songs.length, revealed, shownCount === songs.length && !pickedId);
  const revealing = shownCount < songs.length;
  const index = YEARS.indexOf(year);
  const isLast = index === YEARS.length - 1;
  const nextTarget: Target = isLast ? "summary" : YEARS[index + 1];

  const navigate = (target: Target) => (curate || pickedId ? go(target) : setPending(target));

  // Most songs play from YouTube, so the player loads with the year instead of on the first click.
  useEffect(() => player.video.warmUp(), [player.video]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pending !== null && !dialog.open) dialog.showModal();
    if (pending === null && dialog.open) dialog.close();
  }, [pending]);

  const focus = songs.find((s) => s.id === focusId) ?? picked ?? (revealing ? undefined : songs[0]);
  const focusPlaying = Boolean(focus) && player.playingId === focus?.id;
  const focusIndex = focus ? songs.indexOf(focus) : -1;
  const videoIssue = focus?.youtube && player.loadedId === focus.id && settings.source !== "apple" ? player.video.issue : null;
  const { play } = player;
  const playAt = useCallback(
    (i: number) => {
      const song = songs[i];
      if (!song) return;
      setRevealed((r) => (r[i] ? r : r.map((v, j) => v || j === i)));
      setFocusId(song.id);
      play(song);
    },
    [songs, play],
  );

  // Only the first song starts automatically. Picking any row during the intro cancels it.
  useEffect(() => {
    if (!revealing || shownCount > 0 || introPaused) return;
    const timer = setTimeout(() => playAt(0), INTRO_MS);
    return () => clearTimeout(timer);
  }, [revealing, shownCount, introPaused, playAt]);

  const finishReveal = () => {
    if (revealing) setBurst(revealed.flatMap((shown, i) => (shown ? [] : [i])));
    setRevealed(allShown());
  };

  const togglePause = () => {
    pendingWinner.current = false;
    if (focus) player.toggle(focus);
    else setIntroPaused((paused) => !paused);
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

  // Wait for the tally that includes this pick. A later interaction cancels the automatic play.
  useLayoutEffect(() => {
    if (!pendingWinner.current || !picked || !props.stats) return;
    pendingWinner.current = false;
    if (winner) {
      setFocusId(winner.id);
      if (player.playingId !== winner.id) play(winner);
    } else if (player.loadedId !== picked.id) play(picked);
  }, [picked, winner, props.stats, play, player.playingId, player.loadedId]);

  const save = (song: Song) => {
    pendingWinner.current = !pickedId;
    onPick(song.id);
    // The pick settles the year, so the chat stops voting; the streamer can reopen it.
    round.stop();
    setFocusId(song.id);
    finishReveal();
    if ((pickedId || !props.stats) && player.loadedId !== song.id) play(song);
  };

  const showShares = Boolean(pickedId && stats.total);
  const progress = `Odkryte: ${shownCount} z ${songs.length}.`;
  const intro = introPaused ? "Pauza. Naciśnij spację, żeby zacząć." : "Za chwilę pierwsza piosenka.";
  const status = curate
    ? `${revealing ? `${progress} ` : ""}Wybrano: ${curate.selected.size} z ${songs.length}.${
        curate.selected.size === curate.target ? " Cel osiągnięty." : ` Cel: ${curate.target}.`
      }${curate.saveError ? " Nie zapisano zmian." : ""}`
    : picked
      ? <PickStatus picked={picked} winner={winner} stats={stats} />
      : shownCount === 0
        ? intro
        : revealing
          ? progress
          : "Którą ratujesz? Kliknij piosenkę na liście, żeby jej posłuchać.";
  const showVotes = Boolean(chat) && (round.status !== "idle" || round.votes > 0);
  const chatPick = round.leaders.length === 1 ? round.leaders[0] : -1;
  const chatTie = round.leaders.length > 1;
  // A saved song from outside the top can add one row, hence the spare place in each step.
  const rowSize = songs.length <= 6 ? "huge" : songs.length <= 11 ? "large" : songs.length <= 16 ? "medium" : undefined;
  const half = rowSize === "huge" ? songs.length : Math.ceil(songs.length / 2);
  const sides = [songs.slice(0, half), songs.slice(half)].filter((side) => side.length > 0);
  const secondSide = burst.findIndex((i) => i >= half);

  return (
    <div
      className="page game"
      data-chat={Boolean(chat)}
      data-backward={year < (previousYear ?? year)}
      onClickCapture={() => {
        pendingWinner.current = false;
      }}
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
          <YearCounter year={year} previous={previousYear} />
          <div className="head-text">
            <p className="status" data-saved={Boolean(picked)} aria-live="polite">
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
                  onClick={() => playAt(focusIndex - 1)}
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
                  onClick={togglePause}
                  disabled={!canPlay(focus)}
                  aria-label={focusPlaying ? "Pauza" : "Odtwórz"}
                  title={focusPlaying ? "Pauza" : "Odtwórz"}
                >
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    {focusPlaying ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
                  </svg>
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => playAt(focusIndex + 1)}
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
                  <span className="source-note" role="status">
                    {videoIssue === "manual" ? (
                      <button type="button" className="link-btn" onClick={togglePause}>Uruchom YT</button>
                    ) : videoIssue ? (
                      videoIssue < 0 ? "Brak łączności z YT" : `Błąd YT: ${videoIssue}`
                    ) : "Źródło"}
                  </span>
                  {SOURCES.map(({ source, label, icon }) => {
                    const has = (s: "youtube" | "apple") => (s === "youtube" ? Boolean(focus.youtube) : Boolean(focus.preview));
                    const active = player.loadedId === focus.id ? player.source : null;
                    const wanted = active ?? settings.source ?? "youtube";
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
                        current={revealing && i === focusIndex}
                        focused={focus?.id === song.id}
                        playing={player.playingId === song.id}
                        result={
                          showShares
                            ? { count: stats.counts[song.id] ?? 0, total: stats.total, winner: song.id === winnerId }
                            : undefined
                        }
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
                                share: round.votes ? round.counts[i] / round.votes : null,
                                lead: round.leaders.includes(i),
                              }
                            : undefined
                        }
                        onPlay={() => {
                          setFocusId(song.id);
                          player.toggle(song);
                        }}
                        onReveal={() => playAt(i)}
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
