import { useState } from "react";
import type { Picks } from "./App";
import type { Player } from "./audio";
import { YEARS, findSong } from "./data";
import { PlayerBar } from "./PlayerBar";
import { StreamingLinks } from "./Streaming";
import type { Stats } from "./votes";

type Props = {
  picks: Picks;
  stats: Stats | null;
  player: Player;
  volume: number;
  onVolume: (volume: number) => void;
  onRestart: () => void;
  onJump: (year: number) => void;
  onExit: () => void;
};

const DECADES = [1980, 1990, 2000, 2010, 2020];
const decadeName = (d: number) => `Lata ${String(d).slice(2)}.`;

export function Summary({ picks, stats, player, volume, onVolume, onRestart, onJump, onExit }: Props) {
  const [copied, setCopied] = useState(false);
  const rows = YEARS.map((year) => ({ year, song: picks[year] ? findSong(picks[year]) : undefined }));
  const saved = rows.filter((r) => r.song).length;

  const copy = async () => {
    const text = rows
      .filter((r) => r.song)
      .map((r) => `${r.year}: ${r.song!.artist}, ${r.song!.title}`)
      .join("\n");
    await navigator.clipboard.writeText(`Moja kaseta z uratuj.igor.ovh\n\n${text}\n\nTwoja kolej: https://uratuj.igor.ovh`);
    setCopied(true);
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
          <h1 className="cover-title">Moja kaseta</h1>
          <p className="standfirst">
            Uratowane: {saved} z {YEARS.length} lat.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={copy} disabled={saved === 0}>
              {copied ? "Skopiowano" : "Kopiuj listę"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (confirm("Wyczyścić wszystkie uratowane piosenki i zacząć od 1980?")) onRestart();
              }}
            >
              Od nowa
            </button>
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
                .map(({ year, song }) => (
                  <li key={year} className="tape-row" data-empty={!song} data-loaded={Boolean(song) && player.loadedId === song?.id}>
                    <span className="tape-year num">{year}</span>
                    {song ? (
                      <>
                        <button
                          type="button"
                          className="tape-art"
                          onClick={() => player.toggle(song.id, song.preview)}
                          aria-label={`${player.playingId === song.id ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
                          aria-pressed={player.playingId === song.id}
                          disabled={!song.preview}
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
                        {stats?.[year]?.total ? (
                          <span className="tape-share num" title="Tyle osób uratowało tę samą piosenkę">
                            {Math.round(((stats[year].counts[song.id] ?? 0) / stats[year].total) * 100)}%
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <button type="button" className="link-btn tape-missing" onClick={() => onJump(year)}>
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
