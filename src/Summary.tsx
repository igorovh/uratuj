import { useMemo, useState } from "react";
import type { Picks } from "./App";
import { type Player, canPlay } from "./audio";
import { type Ranking, YEARS, findSong, songsFor } from "./data";
import { PlayerBar } from "./PlayerBar";
import { sharePath } from "./share";
import { StreamingLinks } from "./Streaming";
import { type Stats, formatShare, yearStats } from "./voteStats";
import type { PickSizes } from "./votes";

type Props = {
  picks: Picks;
  sizes?: PickSizes;
  ranking?: Ranking;
  stats: Stats | null;
  player: Player;
  volume: number;
  onVolume: (volume: number) => void;
  onExit: () => void;
} & (
  | { shared?: false; onRestart: () => void; onJump: (year: number) => void; onDuel?: () => void }
  | { shared: true; onOwn: () => void; onImport: () => void }
);

const DECADES = [1980, 1990, 2000, 2010, 2020];
const decadeName = (d: number) => `Lata ${String(d).slice(2)}.`;

export function Summary(props: Props) {
  const { picks, sizes, ranking, stats, player, volume, onVolume, onExit } = props;
  const [copied, setCopied] = useState(false);
  const rows = useMemo(
    () =>
      YEARS.map((year) => {
        const song = picks[year] ? findSong(picks[year]) : undefined;
        if (!song) return { year, song, part: null };
        // Each share comes from the version the song was saved in.
        const list = songsFor(year, sizes?.[year], song.id, ranking).map((s) => s.id);
        const { total, counts } = yearStats(stats, year, list, sizes?.[year]);
        return { year, song, part: total ? (counts[song.id] ?? 0) / total : null };
      }),
    [picks, sizes, ranking, stats],
  );
  const saved = rows.filter((r) => r.song).length;

  const share = async () => {
    const url = location.origin + sharePath(picks);
    // Phones get the system share sheet; desktops just copy the link.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "Moja kaseta", text: "Moja kaseta z polskimi przebojami", url });
      } catch {
        // Closing the share sheet throws; nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      prompt("Skopiuj link do kasety:", url);
    }
  };

  return (
    <div className="page summary">
      <header className="topbar topbar-player">
        <button type="button" className="btn btn-text" onClick={onExit}>
          Menu
        </button>
        <PlayerBar player={player} volume={volume} onVolume={onVolume} />
      </header>

      <main>
        <div className="summary-head">
          <h1 className="cover-title">{props.shared ? "Czyjaś kaseta" : "Moja kaseta"}</h1>
          <p className="standfirst">
            Uratowane: {saved} z {YEARS.length} lat.
          </p>
          <div className="actions">
            {props.shared ? (
              <>
                <button type="button" className="btn btn-primary" onClick={props.onImport}>
                  Zapisz moje wybory
                </button>
                <button type="button" className="btn" onClick={props.onOwn}>
                  Złóż swoją kasetę
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={share} disabled={saved === 0}>
                  {copied ? "Skopiowano link" : "Udostępnij kasetę"}
                </button>
                {props.onDuel && (
                  <button type="button" className="btn" onClick={props.onDuel}>
                    Pojedynek piosenek
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (confirm("Wyczyścić wszystkie uratowane piosenki i zacząć od 1980?")) props.onRestart();
                  }}
                >
                  Od nowa
                </button>
              </>
            )}
          </div>
        </div>

        {DECADES.map((decade) => (
          <section key={decade} className="decade" aria-labelledby={`decade-${decade}`}>
            <h2 className="decade-name" id={`decade-${decade}`}>
              {decadeName(decade)}
            </h2>
            <ol className="tape">
              {rows
                .filter(({ year }) => year >= decade && year < decade + 10)
                .map(({ year, song, part }) => (
                  <li key={year} className="tape-row" data-empty={!song} data-loaded={Boolean(song) && player.loadedId === song?.id}>
                    <span className="tape-year num">{year}</span>
                    {song ? (
                      <>
                        <button
                          type="button"
                          className="tape-art"
                          onClick={() => player.toggle(song)}
                          aria-label={`${player.playingId === song.id ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
                          aria-pressed={player.playingId === song.id}
                          disabled={!canPlay(song)}
                        >
                          {song.art && (
                            <img src={song.art.replace("600x600", "120x120")} alt="" width={120} height={120} loading="lazy" />
                          )}
                        </button>
                        <span className="tape-text">
                          <span className="tape-title">{song.title}</span>
                          <span className="tape-artist">{song.artist}</span>
                        </span>
                        {player.loadedId === song.id && <StreamingLinks song={song} />}
                        {part !== null ? (
                          <span className="tape-share num" title="Tyle osób uratowało tę samą piosenkę">
                            {formatShare(part)}
                          </span>
                        ) : null}
                      </>
                    ) : props.shared ? (
                      <span className="tape-missing">Bez wyboru</span>
                    ) : (
                      <button type="button" className="link-btn tape-missing" onClick={() => props.onJump(year)}>
                        Wybierz piosenkę
                      </button>
                    )}
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </main>
    </div>
  );
}
