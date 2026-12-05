import { type CSSProperties, useState } from "react";
import type { Picks } from "./App";
import type { Player } from "./audio";
import { YEARS, findSong } from "./data";
import { PlayerBar } from "./PlayerBar";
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

export function Summary({ picks, stats, player, volume, onVolume, onRestart, onJump, onExit }: Props) {
  const [copied, setCopied] = useState(false);
  const rows = YEARS.map((year) => ({ year, song: picks[year] ? findSong(picks[year]) : undefined }));
  const saved = rows.filter((r) => r.song).length;

  const copy = async () => {
    const text = rows
      .filter((r) => r.song)
      .map((r) => `${r.year}: ${r.song!.artist}, ${r.song!.title}`)
      .join("\n");
    await navigator.clipboard.writeText(`Moja kaseta: uratowane polskie piosenki\n\n${text}`);
    setCopied(true);
  };

  return (
    <div className="page summary">
      <header className="game-bar">
        <PlayerBar player={player} volume={volume} onVolume={onVolume} />
      </header>
      <header className="poster poster-small">
        <p className="poster-kicker">
          Uratowane: {saved} z {YEARS.length} lat
        </p>
        <h1 className="poster-title">
          Moja <span className="poster-red">kaseta</span>
        </h1>
      </header>

      <div className="menu-actions">
        <button className="btn btn-primary" onClick={copy} disabled={saved === 0}>
          {copied ? "Skopiowano" : "Kopiuj listę"}
        </button>
        <button className="btn" onClick={onExit}>
          Menu
        </button>
        <button
          className="btn"
          onClick={() => {
            if (confirm("Wyczyścić wszystkie uratowane piosenki i zacząć od 1980?")) onRestart();
          }}
        >
          Od nowa
        </button>
      </div>

      <ol className="tracklist">
        {rows.map(({ year, song }, i) => (
          <li key={year} className="track" data-empty={!song} style={{ "--i": i } as CSSProperties}>
            <span className="track-year">{year}</span>
            {song ? (
              <>
                <button
                  className="track-art"
                  onClick={() => player.toggle(song.id, song.preview)}
                  aria-label={`${player.playingId === song.id ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
                  aria-pressed={player.playingId === song.id}
                  disabled={!song.preview}
                >
                  {song.art && <img src={song.art.replace("600x600", "120x120")} alt="" loading="lazy" />}
                </button>
                <span className="track-text">
                  <strong>{song.title}</strong>
                  <span>{song.artist}</span>
                </span>
                {stats?.[year]?.total ? (
                  <span className="track-share" title="Tyle osób uratowało tę samą piosenkę">
                    {Math.round(((stats[year].counts[song.id] ?? 0) / stats[year].total) * 100)}%
                  </span>
                ) : null}
              </>
            ) : (
              <button className="track-missing" onClick={() => onJump(year)}>
                Jeszcze pusto. Wybierz piosenkę
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
