import { type CSSProperties, useState } from "react";
import type { Picks } from "./App";
import type { Player } from "./audio";
import { YEARS, findSong } from "./data";
import { PAPER_NAME, artAt, datelineFor } from "./paper";

type Props = {
  picks: Picks;
  player: Player;
  onRestart: () => void;
  onJump: (year: number) => void;
  onExit: () => void;
};

export function Summary({ picks, player, onRestart, onJump, onExit }: Props) {
  const [copied, setCopied] = useState(false);
  const rows = YEARS.map((year) => ({ year, song: picks[year] ? findSong(picks[year]) : undefined }));
  const saved = rows.filter((r) => r.song).length;
  const today = datelineFor(new Date().getFullYear());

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
      <p className="dateline">
        <span>{today.date}</span>
        <span>Dodatek specjalny</span>
        <span>Egzemplarz bezpłatny</span>
      </p>
      <header className="masthead">
        <p className="ear">
          Wycinki z lat
          <strong>
            {YEARS[0]}–{YEARS.at(-1)}
          </strong>
        </p>
        <p className="masthead-title">{PAPER_NAME}</p>
        <p className="ear">
          Uratowane
          <strong>
            {saved} z {YEARS.length}
          </strong>
        </p>
      </header>

      <section className="front front-summary">
        <p className="kicker">Wydanie specjalne</p>
        <h1 className="headline">Moja kaseta</h1>
        <p className="lede">
          Uratowane: {saved} z {YEARS.length} lat. Wycięte i wklejone do zeszytu, po jednej piosence z każdego
          wydania. Kliknij zdjęcie, żeby posłuchać.
        </p>
        <div className="front-actions">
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
      </section>

      <ol className="clippings">
        {rows.map(({ year, song }, i) => (
          <li
            key={year}
            className="clipping"
            data-empty={!song}
            style={{ "--i": i, "--tilt": `${((year * 7) % 5) - 2}` } as CSSProperties}
          >
            <span className="clip-date">{year}</span>
            {song ? (
              <>
                <button
                  className="clip-photo halftone"
                  onClick={() => player.toggle(song.id, song.preview)}
                  aria-label={`${player.playingId === song.id ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
                  aria-pressed={player.playingId === song.id}
                  disabled={!song.preview}
                >
                  {song.art && <img src={artAt(song.art, 300)} alt="" loading="lazy" />}
                </button>
                <h2 className="clip-title">{song.title}</h2>
                <p className="byline">Wyk. {song.artist}</p>
              </>
            ) : (
              <button className="clip-missing" onClick={() => onJump(year)}>
                Tu brakuje wycinka. Wybierz piosenkę z {year}
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
