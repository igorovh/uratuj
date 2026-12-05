import type { CSSProperties } from "react";
import type { Song } from "./data";

type Props = {
  song: Song;
  catalog: string;
  style: CSSProperties;
  shown: boolean;
  current: boolean;
  playing: boolean;
  state: "open" | "saved" | "lost";
  onPlay: () => void;
  onSave: () => void;
};

export function SongCard({ song, catalog, style, shown, current, playing, state, onPlay, onSave }: Props) {
  if (!shown) {
    return (
      <li className="card card-slot" style={style} aria-hidden="true">
        <div className="sleeve sleeve-empty">
          <span className="slot-disc" />
        </div>
        <span className="card-cat">{catalog}</span>
      </li>
    );
  }

  const label = `${song.artist}, ${song.title}`;
  return (
    <li className="card" style={style} data-state={state} data-current={current}>
      <button
        className="sleeve"
        onClick={onPlay}
        aria-pressed={playing}
        aria-label={`${playing ? "Zatrzymaj" : "Posłuchaj"}: ${label}`}
        disabled={!song.preview}
      >
        {song.art ? (
          <img src={song.art} alt="" loading="lazy" />
        ) : (
          <span className="sleeve-fallback">{song.artist}</span>
        )}
        <span className="disc" data-spinning={playing} aria-hidden="true" />
        <span className="sleeve-play" aria-hidden="true">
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
            Uratowane
          </span>
        )}
      </button>
      <div className="card-label">
        <span className="card-cat">{catalog}</span>
        <strong className="card-title">{song.title}</strong>
        <span className="card-artist">{song.artist}</span>
      </div>
      <button className="save" onClick={onSave} aria-pressed={state === "saved"} aria-label={`Uratuj: ${label}`}>
        {state === "saved" ? "Uratowana" : "Uratuj"}
      </button>
    </li>
  );
}
