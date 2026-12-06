// Temporary panel for fixing a song's YouTube video and start; built only with VITE_ADMIN=1. Remove before release.
import { useEffect, useState } from "react";
import type { Player } from "./audio";
import type { Song } from "./data";

export const ADMIN = import.meta.env.VITE_ADMIN === "1";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const parseTime = (v: string) => {
  const m = v.trim().match(/^(?:(\d+):)?(\d+)$/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
};
const videoId = (v: string) => v.trim().match(/(?:v=|youtu\.be\/|embed\/|shorts\/)?([\w-]{11})(?:[?&#].*)?$/)?.[1] ?? null;

export function AdminPanel({ song, player }: { song: Song; player: Player }) {
  const [video, setVideo] = useState("");
  const [start, setStart] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    setVideo(song.youtube?.id ?? "");
    setStart(song.youtube ? clock(song.youtube.start) : "0:00");
    setStatus("");
  }, [song]);

  const draft = () => {
    const id = videoId(video);
    const seconds = parseTime(start);
    return id && seconds !== null ? { id, start: seconds } : null;
  };

  // Saved changes also patch the loaded song list, so the game uses them until the next rebuild.
  const save = async (apple: boolean) => {
    const pick = draft();
    if (!apple && !pick) return setStatus("Zły link albo czas.");
    const res = await fetch(`${import.meta.env.BASE_URL}api/admin/song`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(apple ? { id: song.id, apple: true } : { id: song.id, youtubeId: pick!.id, start: pick!.start }),
    });
    if (!res.ok) return setStatus(`Nie zapisano (${res.status}). Serwer musi działać z ADMIN=1.`);
    if (apple) {
      delete song.youtube;
      delete song.source;
    } else {
      song.youtube = pick!;
      song.source = "youtube";
    }
    setStatus(apple ? "Zapisano: tylko Apple." : `Zapisano: ${pick!.id} od ${clock(pick!.start)}.`);
    player.play(song);
  };

  return (
    <form
      className="admin-panel"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
    >
      <strong>Admin</strong>
      <span className="admin-song">
        {song.artist}, {song.title}
      </span>
      <label>
        Film
        <input value={video} onChange={(e) => setVideo(e.target.value)} placeholder="link albo ID" size={16} />
      </label>
      <label>
        Start
        <input value={start} onChange={(e) => setStart(e.target.value)} size={5} />
      </label>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => setStart(clock(player.loadedId === song.id ? player.element.currentTime : 0))}
      >
        Teraz
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => {
          const pick = draft();
          if (pick) player.play({ ...song, youtube: pick });
        }}
      >
        Odsłuchaj
      </button>
      <button type="submit" className="btn">
        Zapisz
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => void save(true)}>
        Tylko Apple
      </button>
      <span className="admin-status" aria-live="polite">
        {status}
      </span>
    </form>
  );
}
