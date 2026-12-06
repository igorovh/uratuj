// One YouTube player for the whole app, shown where a VideoSlot sits. Songs start at `start`; the timed reveal
// plays a 30-second clip from there, anything the player starts runs to the end.
export const CLIP_SECONDS = 30;
const HOST = "https://www.youtube-nocookie.com";
// A video that hasn't started by then was blocked (autoplay rules, region, a stall); the Apple preview takes over.
const START_TIMEOUT_MS = 8000;
const DOCK = { width: 356, height: 200 };

export type Video = { id: string; start: number };

type YTPlayer = {
  loadVideoById(o: { videoId: string; startSeconds: number }): void;
  cueVideoById(o: { videoId: string; startSeconds: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setVolume(volume: number): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLIFrameElement,
    o: { events: Record<string, (e: { data: number; target: YTPlayer }) => void> },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

let api: Promise<YTNamespace> | null = null;
// Loaded on the first YouTube song only, so players who never hit one never talk to Google.
function loadApi() {
  api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = null;
      reject(new Error("YouTube API"));
    };
    document.head.append(script);
  });
  return api;
}

export class YouTubeClip extends EventTarget {
  paused = true;
  video: Video | null = null;
  /** Stops at start + 30 s; cleared once the player seeks. */
  clip = false;
  private player: YTPlayer | null = null;
  private creating = false;
  private volume = 100;
  private started = false;
  private startedAt = 0;
  private poll = 0;
  private host: HTMLDivElement | null = null;
  private slot: HTMLElement | null = null;
  private frame = 0;

  get currentTime() {
    if (!this.video) return 0;
    return this.player && this.started ? this.player.getCurrentTime() : this.video.start;
  }

  get duration() {
    return this.player && this.video && this.started ? this.player.getDuration() : 0;
  }

  load(video: Video, clip: boolean) {
    this.video = video;
    this.clip = clip;
    this.started = false;
    this.emit("emptied");
    this.emit("durationchange");
  }

  play() {
    if (!this.video) return;
    this.paused = false;
    this.startedAt = performance.now();
    this.show();
    this.emit("play");
    if (this.player) {
      if (this.player.getPlayerState() === ENDED || !this.started) this.reload();
      else this.player.playVideo();
    } else void this.create();
    this.tick();
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.player?.pauseVideo();
    clearInterval(this.poll);
    this.emit("pause");
  }

  stop() {
    this.pause();
    this.video = null;
    this.started = false;
    this.show();
    this.emit("emptied");
  }

  seek(seconds: number) {
    if (!this.player || !this.video) return;
    this.clip = false;
    this.player.seekTo(seconds, true);
    this.emit("timeupdate");
  }

  setVolume(volume: number) {
    this.volume = Math.round(volume * 100);
    this.player?.setVolume(this.volume);
  }

  /** Places the player over `el`; without a slot it docks in the corner while it plays. */
  attach(el: HTMLElement | null) {
    this.slot = el;
    this.show();
  }

  /** Gives up on this video: -1 no API, -2 never started (blocked autoplay, stalled), else YouTube's error code. */
  private fail(code: number) {
    this.pause();
    this.dispatchEvent(new CustomEvent("error", { detail: code }));
  }

  private resumeFromPlayer() {
    this.paused = false;
    this.started = true;
    this.emit("play");
    this.tick();
  }

  private reload() {
    this.startedAt = performance.now();
    this.started = false;
    this.player!.loadVideoById({ videoId: this.video!.id, startSeconds: this.video!.start });
  }

  private async create() {
    if (this.creating) return;
    this.creating = true;
    let YT: YTNamespace;
    try {
      YT = await loadApi();
    } catch {
      // Blocked by an ad blocker or offline; the Apple preview plays instead.
      this.creating = false;
      return this.fail(-1);
    }
    const v = this.video!;
    const iframe = document.createElement("iframe");
    const params = new URLSearchParams({
      enablejsapi: "1",
      playsinline: "1",
      rel: "0",
      start: String(v.start),
      origin: location.origin,
    });
    iframe.src = `${HOST}/embed/${v.id}?${params}`;
    // The site sends no-referrer, but YouTube refuses embeds without a referrer (error 153).
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allow = "autoplay; encrypted-media; picture-in-picture";
    iframe.title = "Odtwarzacz YouTube";
    this.ensureHost().append(iframe);
    this.show();
    new YT.Player(iframe, {
      events: {
        onReady: (e) => {
          this.player = e.target;
          this.player.setVolume(this.volume);
          if (this.video && !this.paused) this.reload();
        },
        onStateChange: (e) => {
          if (e.data === PLAYING && !this.started) {
            this.started = true;
            this.emit("loadedmetadata");
            this.emit("durationchange");
          }
          // The player's own controls stay usable, so follow them instead of fighting them.
          if (e.data === PLAYING && this.paused && this.video) this.resumeFromPlayer();
          if (e.data === PAUSED && !this.paused) this.pause();
          if (e.data === ENDED && !this.paused) this.finish();
        },
        onError: (e) => this.fail(e.data),
      },
    });
  }

  private tick() {
    clearInterval(this.poll);
    this.poll = window.setInterval(() => {
      if (this.paused) return;
      if (!this.started && performance.now() - this.startedAt > START_TIMEOUT_MS) return this.fail(-2);
      if (this.clip && this.started && this.currentTime >= this.video!.start + CLIP_SECONDS - 0.05) return this.finish();
      this.emit("timeupdate");
    }, 200);
  }

  private finish() {
    this.player?.pauseVideo();
    this.paused = true;
    clearInterval(this.poll);
    this.emit("timeupdate");
    this.emit("ended");
  }

  private emit(type: string) {
    this.dispatchEvent(new Event(type));
  }

  private ensureHost() {
    if (!this.host) {
      this.host = document.createElement("div");
      this.host.className = "yt-host";
      document.body.append(this.host);
    }
    return this.host;
  }

  // Follows the slot every frame, since the page layout and view transitions move it.
  private show() {
    cancelAnimationFrame(this.frame);
    const host = this.host;
    if (!host) return;
    const visible = Boolean(this.video) && (Boolean(this.slot) || !this.paused);
    host.dataset.visible = String(visible);
    if (!visible) return;
    const place = () => {
      if (this.slot?.isConnected) {
        const r = this.slot.getBoundingClientRect();
        Object.assign(host.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        host.dataset.docked = "false";
      } else {
        Object.assign(host.style, {
          left: `${innerWidth - DOCK.width - 16}px`,
          top: `${innerHeight - DOCK.height - 16}px`,
          width: `${DOCK.width}px`,
          height: `${DOCK.height}px`,
        });
        host.dataset.docked = "true";
      }
      this.frame = requestAnimationFrame(place);
    };
    place();
  }
}
