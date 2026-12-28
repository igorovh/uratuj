import { type CSSProperties, useEffect, useMemo, useState } from "react";
import type { Settings } from "./App";
import { type Player, canPlay } from "./audio";
import { type Song, findSong } from "./data";
import { type DuelSave, replay, roundName } from "./knockout";
import { PlayerBar } from "./PlayerBar";
import { StreamingLinks } from "./Streaming";
import { ThemeToggle } from "./ThemeToggle";
import { VideoSlot } from "./VideoSlot";
import { ChatChannel, ChatStatus, votesLabel } from "./ChatBar";
import type { ChatSession } from "./useChat";
import { useDuelChat } from "./useDuelChat";
import { formatShare } from "./voteStats";

type Common = {
  player: Player;
  settings: Settings;
  theme: "light" | "dark";
  setSettings: (s: Settings) => void;
  onTape: () => void;
  onExit: () => void;
};

// YouTube needs a player of at least 200 px, more than a card is wide on a phone.
function useNarrow() {
  const query = "(max-width: 40rem)";
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setNarrow(list.matches);
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, []);
  return narrow;
}

function Topbar({ folio, theme, settings, setSettings, onExit, children }: Common & { folio?: string; children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <button type="button" className="btn btn-text" onClick={onExit}>
        Menu
      </button>
      {folio && <p className="folio">{folio}</p>}
      <div className="topbar-end">
        {children}
        <ThemeToggle theme={theme} onChange={(t) => setSettings({ ...settings, theme: t })} />
      </div>
    </header>
  );
}

const PlayIcon = ({ playing }: { playing: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
  </svg>
);

function Cover({ song, player, video, className }: { song: Song; player: Player; video: boolean; className: string }) {
  const playing = player.playingId === song.id;
  if (video && player.source === "youtube" && player.loadedId === song.id) {
    return <VideoSlot clip={player.video} className={className} />;
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => player.toggle(song)}
      aria-pressed={playing}
      aria-label={`${playing ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
      disabled={!canPlay(song)}
    >
      {song.art ? <img src={song.art} alt="" width={600} height={600} /> : <span className="spot-fallback">{song.artist}</span>}
      <span className="spot-play" aria-hidden="true">
        <PlayIcon playing={playing} />
      </span>
    </button>
  );
}

// Polish plural: 1 wybór, 2–4 wybory, 5+ wyborów (but 12–14 wyborów).
function choicesLeft(n: number) {
  const ones = n % 10;
  const tens = n % 100;
  if (n === 1) return "1 wybór";
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? `${n} wybory` : `${n} wyborów`;
}

/** Asked once the tape is done: play the duel now or just look at the tape. */
export function DuelIntro(props: Common & { songs: string[]; save: DuelSave | null; onStart: () => void; onResume: () => void }) {
  const { songs, save } = props;
  const state = useMemo(() => (save ? replay(save) : null), [save]);
  const covers = songs.map(findSong).filter((s): s is Song => Boolean(s));
  return (
    <div className="page duel-intro">
      <Topbar {...props} />
      <main className="duel-intro-body">
        <div className="duel-intro-text">
          <p className="duel-kicker">Kaseta gotowa</p>
          <h1 className="cover-title">Pojedynek piosenek</h1>
          <p className="standfirst">
            Twoje {songs.length} piosenek staje do pojedynków, po dwie naraz. Wybierasz jedną, druga odpada. Po{" "}
            {songs.length - 1} wyborach zostanie ta jedna, najważniejsza.
          </p>
          <div className="actions">
            {state && !state.champion && state.done > 0 ? (
              <>
                <button type="button" className="btn btn-primary" onClick={props.onResume}>
                  Dokończ pojedynek: {choicesLeft(state.total - state.done)} do końca
                </button>
                <button type="button" className="btn" onClick={props.onStart}>
                  Zacznij od nowa
                </button>
              </>
            ) : state?.champion ? (
              <>
                <button type="button" className="btn btn-primary" onClick={props.onResume}>
                  Zobacz zwycięzcę
                </button>
                <button type="button" className="btn" onClick={props.onStart}>
                  Nowy pojedynek
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={props.onStart}>
                Zaczynamy pojedynek
              </button>
            )}
            <button type="button" className="btn btn-text" onClick={props.onTape}>
              Zobacz kasetę
            </button>
          </div>
        </div>
        <ol className="duel-mosaic" aria-hidden="true">
          {covers.map((s, i) => (
            <li key={s.id} style={{ "--i": i } as CSSProperties}>
              {s.art && <img src={s.art.replace("600x600", "120x120")} alt="" width={120} height={120} loading="lazy" />}
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}

type Props = Common & {
  save: DuelSave;
  chat: ChatSession | null;
  onChange: (save: DuelSave) => void;
  onRestart: () => void;
};

export function Duel(props: Props) {
  const { save, player, settings, setSettings, onChange } = props;
  const state = useMemo(() => replay(save), [save]);
  const votes = useDuelChat(props.chat, state.done);
  const narrow = useNarrow();
  const pair = state.pair?.map(findSong) as [Song, Song] | undefined;

  const choose = (side: 0 | 1) => {
    if (!state.pair) return;
    player.stop();
    onChange({ ...save, choices: [...save.choices, side] });
  };
  const undo = () => {
    player.stop();
    onChange({ ...save, choices: save.choices.slice(0, -1) });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || !pair) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (player.playingId) player.pause();
        else player.resume();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const undoButton = save.choices.length > 0 && (
    <button type="button" className="btn btn-text" onClick={undo} title="Cofnij ostatni wybór">
      Cofnij
    </button>
  );

  if (state.champion) {
    return <Result {...props} champion={state.champion} state={state} undoButton={undoButton} />;
  }
  if (!pair || pair.some((s) => !s)) {
    return (
      <div className="page">
        <Topbar {...props} />
        <p className="empty">Na kasecie brakuje piosenek do pojedynku.</p>
      </div>
    );
  }

  const last = state.last && { winner: findSong(state.last.winner), loser: findSong(state.last.loser) };
  const status = last?.winner && last.loser
    ? `Zostaje „${last.winner.title}”. Odpada „${last.loser.title}”.`
    : "Kliknij okładkę, żeby posłuchać. Wybierz jedną, druga odpada.";
  const videoSong = player.source === "youtube" ? pair.find((s) => s.id === player.loadedId) : undefined;

  return (
    <div className="page duel">
      <Topbar {...props} folio={`Pojedynek ${state.done + 1} z ${state.total}`}>
        {undoButton}
      </Topbar>
      <main className="duel-sheet">
        <div className="duel-head">
          <h1 className="duel-round">{roundName(state.roundSize, state.round)}</h1>
          <p className="status" aria-live="polite">
            {status}
          </p>
        </div>
        <div
          className="duel-meter"
          role="progressbar"
          aria-label="Postęp pojedynku"
          aria-valuemin={0}
          aria-valuemax={state.total}
          aria-valuenow={state.done}
          style={{ "--done": state.done / state.total } as CSSProperties}
        />
        {props.chat && (
          <section className="chat-bar" aria-label="Czat">
            <span className="chat-who">
              <ChatChannel chat={props.chat} />
              <ChatStatus chat={props.chat} compact />
            </span>
            <p className="chat-voting" data-open="true">
              Wpisz na czacie {votes.numbers[0]} albo {votes.numbers[1]}
            </p>
            <p className="chat-count" title="Głosy w tym pojedynku i łącznie w tej grze">
              <span className="num">{votesLabel(votes.total)}</span>, łącznie <span className="num">{props.chat.total}</span>
            </p>
            <div className="chat-actions">
              <button type="button" className="btn" onClick={props.chat.disconnect}>
                Rozłącz
              </button>
            </div>
          </section>
        )}
        <div className="duel-pair" key={state.done}>
          {pair.map((song, side) => [
            side === 1 && (
              <span key="or" className="duel-or" aria-hidden="true">
                kontra
              </span>
            ),
            <article key={song.id} className="duel-card" data-playing={player.playingId === song.id}>
              <Cover song={song} player={player} video={!narrow} className="duel-art" />
              <p className="duel-year num">{song.year}</p>
              <h2 className="duel-title">{song.title}</h2>
              <p className="duel-artist">{song.artist}</p>
              {props.chat && (
                <p className="duel-votes" data-lead={votes.leader === side}>
                  <span className="duel-vote-number num" title="Ten numer wpisują widzowie">
                    <span className="visually-hidden">Na czacie wpisz </span>
                    {votes.numbers[side]}
                  </span>
                  <span className="num">{votesLabel(votes.counts[side])}</span>
                  {votes.total > 0 && (
                    <span className="duel-vote-share num">{formatShare(votes.counts[side] / votes.total)}</span>
                  )}
                  <span
                    className="duel-vote-bar"
                    style={{ "--share": votes.total ? votes.counts[side] / votes.total : 0 } as CSSProperties}
                    aria-hidden="true"
                  />
                </p>
              )}
              <button
                type="button"
                className="btn btn-primary duel-pick"
                aria-label={`Zostaje: ${song.artist}, ${song.title}`}
                onClick={() => choose(side as 0 | 1)}
              >
                Ta zostaje
              </button>
            </article>,
          ])}
        </div>
        {narrow && videoSong && <VideoSlot clip={player.video} className="duel-video" />}
      </main>
      <footer className="duel-player">
        <PlayerBar player={player} volume={settings.volume} onVolume={(volume) => setSettings({ ...settings, volume })} />
      </footer>
    </div>
  );
}

function Result(props: Props & { champion: string; state: ReturnType<typeof replay>; undoButton: React.ReactNode }) {
  const { player, settings, setSettings, state } = props;
  const champion = findSong(props.champion)!;
  const finalist = findSong(state.out.at(-1) ?? "");
  const beaten = (state.beaten.get(champion.id) ?? []).map(findSong).filter((s): s is Song => Boolean(s));

  return (
    <div className="page duel duel-done">
      <Topbar {...props}>{props.undoButton}</Topbar>
      <main className="duel-result">
        <div className="duel-champion">
          <Cover song={champion} player={player} video className="duel-art duel-champion-art" />
          <div className="duel-champion-text">
            <p className="duel-kicker">Twoja piosenka wszech czasów</p>
            <h1 className="duel-champion-title">{champion.title}</h1>
            <p className="duel-champion-artist">
              {champion.artist}, <span className="num">{champion.year}</span>
            </p>
            {finalist && (
              <p className="duel-note">
                W finale wygrała z „{finalist.title}” ({finalist.artist}).
              </p>
            )}
            <StreamingLinks song={champion} />
            <PlayerBar
              player={player}
              volume={settings.volume}
              onVolume={(volume) => setSettings({ ...settings, volume })}
              variant="spot"
            />
            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={props.onRestart}>
                Jeszcze raz
              </button>
              <button type="button" className="btn" onClick={props.onTape}>
                Moja kaseta
              </button>
            </div>
          </div>
        </div>

        <section className="duel-path" aria-labelledby="duel-path-title">
          <h2 className="decade-name" id="duel-path-title">
            Droga do zwycięstwa
          </h2>
          <ol className="tape">
            {beaten.map((song, i) => (
              <li key={song.id} className="tape-row" data-loaded={player.loadedId === song.id}>
                <span className="tape-year num">{song.year}</span>
                <button
                  type="button"
                  className="tape-art"
                  onClick={() => player.toggle(song)}
                  aria-label={`${player.playingId === song.id ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
                  aria-pressed={player.playingId === song.id}
                  disabled={!canPlay(song)}
                >
                  {song.art && <img src={song.art.replace("600x600", "120x120")} alt="" width={120} height={120} loading="lazy" />}
                </button>
                <span className="tape-text">
                  <span className="tape-title">{song.title}</span>
                  <span className="tape-artist">{song.artist}</span>
                </span>
                <span className="tape-share duel-stage">{i === beaten.length - 1 ? "finał" : `${i + 1}. pojedynek`}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
