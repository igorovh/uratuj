import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type Player = {
  playingId: string | null;
  play: (id: string, url: string | null) => void;
  toggle: (id: string, url: string | null) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
};

export function usePlayer(volume: number): Player {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const currentId = useRef<string | null>(null);

  if (!audio.current && typeof Audio !== "undefined") {
    audio.current = new Audio();
    audio.current.preload = "auto";
  }

  useEffect(() => {
    const el = audio.current!;
    const onEnd = () => setPlayingId(null);
    el.addEventListener("ended", onEnd);
    return () => {
      el.removeEventListener("ended", onEnd);
      el.pause();
    };
  }, []);

  useEffect(() => {
    audio.current!.volume = volume;
  }, [volume]);

  const stop = useCallback(() => {
    audio.current!.pause();
    currentId.current = null;
    setPlayingId(null);
  }, []);

  const play = useCallback((id: string, url: string | null) => {
    const el = audio.current!;
    if (!url) {
      el.pause();
      currentId.current = null;
      setPlayingId(null);
      return;
    }
    if (el.src !== url) el.src = url;
    el.currentTime = 0;
    currentId.current = id;
    setPlayingId(id);
    // Rejected when the browser blocks autoplay; the card still shows, the user can press play.
    el.play().catch(() => setPlayingId(null));
  }, []);

  const toggle = useCallback(
    (id: string, url: string | null) => {
      if (currentId.current === id && !audio.current!.paused) stop();
      else play(id, url);
    },
    [play, stop],
  );

  const pause = useCallback(() => {
    audio.current!.pause();
    setPlayingId(null);
  }, []);

  const resume = useCallback(() => {
    const id = currentId.current;
    if (!id) return;
    setPlayingId(id);
    audio.current!.play().catch(() => setPlayingId(null));
  }, []);

  return useMemo(
    () => ({ playingId, play, toggle, pause, resume, stop }),
    [playingId, play, toggle, pause, resume, stop],
  );
}
