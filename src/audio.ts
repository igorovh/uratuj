import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type Player = {
  /** Song that is audible right now. */
  playingId: string | null;
  /** Song loaded in the player, playing or paused. */
  loadedId: string | null;
  element: HTMLAudioElement;
  play: (id: string, url: string | null) => void;
  toggle: (id: string, url: string | null) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  seek: (seconds: number) => void;
};

export function usePlayer(volume: number): Player {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const currentId = useRef<string | null>(null);

  if (!audio.current) {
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

  const load = useCallback((id: string | null) => {
    currentId.current = id;
    setLoadedId(id);
  }, []);

  const stop = useCallback(() => {
    audio.current!.pause();
    load(null);
    setPlayingId(null);
  }, [load]);

  const play = useCallback(
    (id: string, url: string | null) => {
      const el = audio.current!;
      if (!url) return stop();
      if (el.src !== url) el.src = url;
      el.currentTime = 0;
      load(id);
      setPlayingId(id);
      // Rejected when the browser blocks autoplay; the card still shows, the user can press play.
      el.play().catch(() => setPlayingId(null));
    },
    [load, stop],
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

  const toggle = useCallback(
    (id: string, url: string | null) => {
      if (currentId.current !== id) play(id, url);
      else if (audio.current!.paused) resume();
      else pause();
    },
    [play, pause, resume],
  );

  const seek = useCallback((seconds: number) => {
    audio.current!.currentTime = seconds;
  }, []);

  return useMemo(
    () => ({ playingId, loadedId, element: audio.current!, play, toggle, pause, resume, stop, seek }),
    [playingId, loadedId, play, toggle, pause, resume, stop, seek],
  );
}
