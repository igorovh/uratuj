import type { CSSProperties } from "react";
import type { Song } from "./data";

type Props = {
  song: Song;
  rubric: string;
  style: CSSProperties;
  shown: boolean;
  current: boolean;
  playing: boolean;
  state: "open" | "saved" | "lost";
  onPlay: () => void;
  onSave: () => void;
};

export function SongCard({ song, rubric, style, shown, current, playing, state, onPlay, onSave }: Props) {
  if (!shown) {
    return (
      <li className="article article-slot" style={style} aria-hidden="true">
        <p className="rubric">{rubric}</p>
        <div className="photo photo-empty">
          <span>W druku</span>
        </div>
        <span className="greek" />
        <span className="greek greek-short" />
      </li>
    );
  }

  const label = `${song.artist}, ${song.title}`;
  return (
    <li className="article" style={style} data-state={state} data-current={current} data-playing={playing}>
      <p className="rubric">
        <span>{rubric}</span>
        {playing && <span className="on-air">Na antenie</span>}
      </p>
      <button
        className="photo halftone"
        onClick={onPlay}
        aria-pressed={playing}
        aria-label={`${playing ? "Zatrzymaj" : "Posłuchaj"}: ${label}`}
        disabled={!song.preview}
      >
        {song.art ? (
          <img src={song.art} alt="" loading="lazy" />
        ) : (
          <span className="photo-fallback">{song.artist}</span>
        )}
        <span className="photo-play" aria-hidden="true">
          {playing ? (
            <svg viewBox="0 0 24 24">
              <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24">
              <path d="M7 4l13 8-13 8z" />
            </svg>
          )}
        </span>
        {state === "saved" && (
          <span className="stamp" aria-hidden="true">
            <small>Express Przebojów</small>
            Uratowano
            <small>{song.year}</small>
          </span>
        )}
      </button>
      <h2 className="article-title">{song.title}</h2>
      <p className="byline">Wyk. {song.artist}</p>
      {state === "lost" && (
        <p className="lost-note" aria-hidden="true">
          Zdjęto z druku
        </p>
      )}
      <button className="save" onClick={onSave} aria-pressed={state === "saved"} aria-label={`Uratuj: ${label}`}>
        {state === "saved" ? "Uratowana" : "Uratuj"}
      </button>
    </li>
  );
}
