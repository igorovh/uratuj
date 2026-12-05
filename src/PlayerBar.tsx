import { type CSSProperties, useEffect, useState } from "react";
import type { Player } from "./audio";
import { findSong } from "./data";
import { StreamingLinks } from "./Streaming";

// "spot" sits under a cover that already names the song and plays it, so it keeps only the seek row and the volume.
type Props = { player: Player; volume: number; onVolume: (volume: number) => void; variant?: "bar" | "spot" };

function useProgress(el: HTMLAudioElement) {
  const [progress, setProgress] = useState({ time: 0, duration: 0 });
  useEffect(() => {
    const update = () => setProgress({ time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0 });
    const events = ["timeupdate", "durationchange", "loadedmetadata", "seeked", "emptied"];
    for (const e of events) el.addEventListener(e, update);
    return () => {
      for (const e of events) el.removeEventListener(e, update);
    };
  }, [el]);
  return progress;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function PlayerBar({ player, volume, onVolume, variant = "bar" }: Props) {
  const { time, duration } = useProgress(player.element);
  const song = player.loadedId ? findSong(player.loadedId) : undefined;
  const playing = Boolean(song) && player.playingId === song?.id;
  const bar = variant === "bar";

  return (
    <div className="player" data-variant={variant} data-active={Boolean(song)}>
      {bar && (
        <div className="player-now">
          <span className="player-thumb">
            {song?.art && <img src={song.art.replace("600x600", "120x120")} alt="" width={120} height={120} />}
          </span>
          <button
            type="button"
            className="player-toggle"
            onClick={() => (playing ? player.pause() : player.resume())}
            disabled={!song}
            aria-label={playing ? "Pauza" : "Odtwórz"}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M7 4l13 8-13 8z" />}
            </svg>
          </button>
          <p className="player-title">
            {song ? (
              <>
                <span className="player-song">{song.title}</span>
                <span className="player-artist">{song.artist}</span>
              </>
            ) : (
              <span className="player-artist">Nic nie gra. Kliknij okładkę, żeby posłuchać.</span>
            )}
          </p>
        </div>
      )}
      <div className="player-seek">
        <span className="player-time">{clock(song ? time : 0)}</span>
        <input
          type="range"
          min={0}
          max={duration || 30}
          step={0.1}
          value={song ? time : 0}
          disabled={!song || !duration}
          aria-label="Przewiń utwór"
          aria-valuetext={`${clock(time)} z ${clock(duration)}`}
          style={{ "--fill": song && duration ? `${(time / duration) * 100}%` : "0%" } as CSSProperties}
          onChange={(e) => player.seek(Number(e.target.value))}
        />
        <span className="player-time">{clock(song ? duration : 0)}</span>
      </div>
      {bar && song && <StreamingLinks song={song} />}
      <label className="volume">
        <span className="visually-hidden">Głośność</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" />
          {volume > 0 && <path d="M16 9a4 4 0 010 6" />}
          {volume > 0.5 && <path d="M18.5 6.5a7.5 7.5 0 010 11" />}
        </svg>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          style={{ "--fill": `${volume * 100}%` } as CSSProperties}
          onChange={(e) => onVolume(Number(e.target.value))}
        />
      </label>
    </div>
  );
}
