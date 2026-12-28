import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Song } from "./data";
import { YouTubeClip } from "./youtube";

/** What the UI reads to draw progress, whichever source plays. */
export type Media = EventTarget & { readonly currentTime: number; readonly duration: number; readonly paused: boolean };

export type Player = {
  /** Song that is audible right now. */
  playingId: string | null;
  /** Song loaded in the player, playing or paused. */
  loadedId: string | null;
  /** Where the loaded song plays from; a YouTube song falls back to Apple when its video fails. */
  source: "apple" | "youtube" | null;
  element: Media;
  video: YouTubeClip;
  play: (song: Song) => void;
  toggle: (song: Song) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  seek: (seconds: number) => void;
  /** Switches the preferred source; a loaded song starts again from the new one. */
  prefer: (source: "youtube" | "apple") => void;
};

export const canPlay = (song: Song) => Boolean(song.youtube || song.preview);

const FORWARDED = ["timeupdate", "durationchange", "loadedmetadata", "seeked", "emptied", "ended", "play", "pause"];

// Re-emits the events of whichever source is active, so listeners don't care where the sound comes from.
class Output extends EventTarget implements Media {
  readonly audio = new Audio();
  readonly video = new YouTubeClip();
  active: HTMLAudioElement | YouTubeClip = this.audio;

  constructor() {
    super();
    this.audio.preload = "auto";
    for (const source of [this.audio, this.video]) {
      for (const type of FORWARDED) {
        source.addEventListener(type, () => {
          if (this.active === source) this.dispatchEvent(new Event(type));
        });
      }
    }
  }

  get currentTime() {
    return this.active.currentTime;
  }

  get duration() {
    return this.active.duration;
  }

  get paused() {
    return this.active.paused;
  }

  use(next: HTMLAudioElement | YouTubeClip) {
    const previous = this.active;
    if (next === previous) return;
    this.active = next;
    previous.pause();
    if (previous === this.video) this.video.stop();
    this.dispatchEvent(new Event("emptied"));
  }
}

export function usePlayer(volume: number, source: "youtube" | "apple"): Player {
  const output = useRef<Output | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [active, setSource] = useState<Player["source"]>(null);
  const current = useRef<Song | null>(null);
  const preferred = useRef(source);
  preferred.current = source;

  output.current ??= new Output();
  const out = output.current;

  const playApple = useCallback(
    (song: Song, resume = false) => {
      const el = out.audio;
      out.use(el);
      setSource("apple");
      if (el.src !== song.preview) el.src = song.preview!;
      else if (el.error) el.load();
      if (!resume || el.ended) el.currentTime = 0;
      el.play().catch(() => {
        // Switching songs or sources can reject an earlier play request.
        if (out.active === el && el.paused && current.current?.id === song.id) setPlayingId(null);
      });
    },
    [out],
  );

  useEffect(() => {
    const onEnd = () => setPlayingId(null);
    const onAudioError = () => {
      if (out.active !== out.audio) return;
      out.audio.pause();
      setPlayingId(null);
    };
    // Pausing or playing in YouTube's own controls updates the buttons too.
    const onPause = () => {
      if (out.active === out.video) setPlayingId(null);
    };
    const onPlay = () => {
      if (out.active === out.video && current.current) setPlayingId(current.current.id);
    };
    // A removed, blocked or region-locked video plays the Apple preview instead.
    const onVideoError = () => {
      const song = current.current;
      if (out.active !== out.video || !song) return;
      if (song.preview) {
        setPlayingId(song.id);
        playApple(song);
      } else setPlayingId(null);
    };
    out.addEventListener("ended", onEnd);
    out.audio.addEventListener("error", onAudioError);
    out.video.addEventListener("pause", onPause);
    out.video.addEventListener("play", onPlay);
    out.video.addEventListener("error", onVideoError);
    return () => {
      out.removeEventListener("ended", onEnd);
      out.audio.removeEventListener("error", onAudioError);
      out.video.removeEventListener("pause", onPause);
      out.video.removeEventListener("play", onPlay);
      out.video.removeEventListener("error", onVideoError);
      out.audio.pause();
      out.video.pause();
    };
  }, [out, playApple]);

  useEffect(() => {
    out.audio.volume = volume;
    out.video.setVolume(volume);
  }, [out, volume]);

  const stop = useCallback(() => {
    out.audio.pause();
    out.video.stop();
    current.current = null;
    setLoadedId(null);
    setSource(null);
    setPlayingId(null);
  }, [out]);

  const play = useCallback(
    (song: Song) => {
      if (!canPlay(song)) return stop();
      current.current = song;
      setLoadedId(song.id);
      setPlayingId(song.id);
      if (song.youtube && !(preferred.current === "apple" && song.preview)) {
        out.use(out.video);
        setSource("youtube");
        out.video.load(song.youtube);
        out.video.play();
      } else playApple(song);
    },
    [out, stop, playApple],
  );

  const pause = useCallback(() => {
    out.active.pause();
    setPlayingId(null);
  }, [out]);

  const resume = useCallback(() => {
    const song = current.current;
    if (!song) return;
    setPlayingId(song.id);
    if (out.active === out.video) out.video.play();
    else playApple(song, true);
  }, [out, playApple]);

  const toggle = useCallback(
    (song: Song) => {
      if (current.current?.id !== song.id) play(song);
      else if (out.paused) resume();
      else pause();
    },
    [out, play, pause, resume],
  );

  const seek = useCallback(
    (seconds: number) => {
      if (out.active === out.video) out.video.seek(seconds);
      else out.audio.currentTime = seconds;
    },
    [out],
  );

  const prefer = useCallback(
    (next: "youtube" | "apple") => {
      preferred.current = next;
      if (current.current) play(current.current);
    },
    [play],
  );

  return useMemo(
    () => ({ playingId, loadedId, source: active, element: out, video: out.video, play, toggle, pause, resume, stop, seek, prefer }),
    [playingId, loadedId, active, out, play, toggle, pause, resume, stop, seek, prefer],
  );
}
