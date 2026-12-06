// One YouTube player for the whole app, shown where a VideoSlot sits. Songs start at `start`; the timed reveal
// plays a 30-second clip from there, anything the player starts runs to the end.
export const CLIP_SECONDS = 30;
const HOST = "https://www.youtube-nocookie.com";
// A load that hasn't started gets a play nudge, then one reload; after that the Apple preview takes over.
const NUDGE_MS = 2000;
const RETRY_MS = 4000;
const START_TIMEOUT_MS = 7000;
// A pause this soon after the start, before the video moved, is the browser blocking sound, not the listener.
const BLOCKED_MS = 1500;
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
  private nudged = 0;
  private playingSince = 0;
  private lastTime = 0;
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

  /** Builds the player ahead of the first song, so a click starts the video right away. */
  warmUp() {
    if (!this.player) void this.create();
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
    this.nudged = 0;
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

  /** Gives up on this video: -1 no API, -2 never started, -3 sound blocked, else YouTube's error code. */
  private fail(code: number) {
    this.pause();
    this.dispatchEvent(new CustomEvent("error", { detail: code }));
  }

  // "userpause"/"userplay" mark changes made in YouTube's own controls, so the game can follow them.
  private resumeFromPlayer() {
    this.paused = false;
    this.started = true;
    this.emit("play");
    this.emit("userplay");
    this.tick();
  }

  private pausedByPlayer() {
    this.paused = true;
    clearInterval(this.poll);
    this.emit("pause");
    this.emit("userpause");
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
    const iframe = document.createElement("iframe");
    // The player keeps its controls; its keyboard stays off so the game's shortcuts work while it has focus.
    const params = new URLSearchParams({
      enablejsapi: "1", playsinline: "1", rel: "0", disablekb: "1", iv_load_policy: "3", origin: location.origin,
    });
    // Warmed up before any song, the player starts empty and gets its video from loadVideoById.
    iframe.src = `${HOST}/embed/${this.video?.id ?? ""}?${params}`;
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
            this.playingSince = performance.now();
            this.lastTime = this.player?.getCurrentTime() ?? 0;
            this.emit("loadedmetadata");
            this.emit("durationchange");
          }
          // The player's own controls stay usable, so follow them instead of fighting them.
          if (e.data === PLAYING && this.paused && this.video) this.resumeFromPlayer();
          // Loading a new video over a playing one reports the old one paused; only a pause after the start is real.
          if (e.data === PAUSED && !this.paused && this.started) {
            const blocked = performance.now() - this.playingSince < BLOCKED_MS && this.currentTime - (this.video?.start ?? 0) < 1;
            if (blocked) this.fail(-3);
            else this.pausedByPlayer();
          }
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
      if (!this.started && this.player) {
        const waited = performance.now() - this.startedAt;
        // Loads sometimes sit on a black frame until someone presses play; do that for the player, then reload once.
        if (waited > NUDGE_MS && this.nudged === 0) {
          this.nudged = 1;
          this.player.playVideo();
        } else if (waited > RETRY_MS && this.nudged === 1) {
          this.nudged = 2;
          this.player.loadVideoById({ videoId: this.video!.id, startSeconds: this.video!.start });
        } else if (waited > START_TIMEOUT_MS) return this.fail(-2);
      } else if (!this.started && performance.now() - this.startedAt > START_TIMEOUT_MS) return this.fail(-2);
      const now = this.currentTime;
      // A jump means someone seeked in the player; from then on the song plays out instead of stopping at 30 s.
      if (this.started && Math.abs(now - this.lastTime) > 2) this.clip = false;
      this.lastTime = now;
      if (this.clip && this.started && now >= this.video!.start + CLIP_SECONDS - 0.05) return this.finish();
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
