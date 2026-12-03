// A YouTube player in an iframe, controlled by messages. YouTube's own player script would do
// the same, but it would run YouTube's code in the app; this talks to the iframe directly, in the
// format that script uses.

const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";
/** How often to call the player until it answers, as YouTube's script does. */
const LISTEN_MS = 250;
/** The player's state while a video plays. */
const PLAYING = 1;

export interface PlayerState {
  /** False until the player answers; commands before then are dropped. */
  ready: boolean;
  playing: boolean;
  /** Seconds. */
  currentTime: number;
  duration: number;
  /** YouTube's error code, when the video can't play here. */
  error: number | null;
}

export const INITIAL_PLAYER_STATE: PlayerState = {
  ready: false,
  playing: false,
  currentTime: 0,
  duration: 0,
  error: null,
};

/** The message the player sends: an event, and for some events the values that changed. */
interface PlayerMessage {
  event?: string;
  info?: unknown;
}

/**
 * Plays a video in an iframe inside `parent`, starting at once, `start` seconds in. `onChange` gets the player's
 * state whenever it changes. `destroy` removes the iframe, which stops the video.
 */
export class YouTubePlayer {
  private readonly iframe: HTMLIFrameElement;
  private readonly win: Window;
  private state: PlayerState = INITIAL_PLAYER_STATE;
  private listenTimer: number | undefined;

  constructor(
    parent: HTMLElement,
    videoId: string,
    start: number,
    private readonly onChange: (state: PlayerState) => void,
  ) {
    const doc = parent.ownerDocument;
    this.win = doc.defaultView ?? window;
    const params = new URLSearchParams({
      enablejsapi: "1",
      autoplay: "1",
      playsinline: "1",
      rel: "0",
      widgetid: "1",
    });
    if (start > 0) params.set("start", String(Math.floor(start)));
    // The player sends its messages to this origin. Some apps' pages have none.
    const origin = this.win.location.origin;
    if (origin && origin !== "null") params.set("origin", origin);

    this.iframe = doc.createElement("iframe");
    this.iframe.src = `${PLAYER_ORIGIN}/embed/${encodeURIComponent(videoId)}?${params}`;
    this.iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    this.iframe.allowFullscreen = true;
    this.iframe.referrerPolicy = "strict-origin-when-cross-origin";
    this.iframe.title = "Video";
    this.iframe.addEventListener("load", this.listen);
    this.win.addEventListener("message", this.receive);
    parent.replaceChildren(this.iframe);
  }

  play(): void {
    this.command("playVideo");
  }

  pause(): void {
    this.command("pauseVideo");
  }

  seekTo(seconds: number): void {
    this.command("seekTo", [Math.max(0, seconds), true]);
    this.update({ currentTime: Math.max(0, seconds) });
  }

  /** Plays another video in the same player, `start` seconds in. */
  load(videoId: string, start: number): void {
    this.command("loadVideoById", [{ videoId, startSeconds: Math.floor(start) }]);
    this.update({ currentTime: start, duration: 0, error: null });
  }

  destroy(): void {
    this.win.clearInterval(this.listenTimer);
    this.win.removeEventListener("message", this.receive);
    this.iframe.remove();
  }

  /** Tells the player to send its events here, until it answers. */
  private readonly listen = (): void => {
    this.win.clearInterval(this.listenTimer);
    const call = () => this.post({ event: "listening", id: 1, channel: "widget" });
    call();
    this.listenTimer = this.win.setInterval(call, LISTEN_MS);
  };

  private readonly receive = (event: MessageEvent): void => {
    if (event.source !== this.iframe.contentWindow || event.origin !== PLAYER_ORIGIN) return;
    let message: unknown;
    try {
      message = typeof event.data === "string" ? (JSON.parse(event.data) as unknown) : event.data;
    } catch {
      return;
    }
    if (!message || typeof message !== "object") return;
    this.win.clearInterval(this.listenTimer);
    const { event: name, info } = message as PlayerMessage;

    switch (name) {
      case "onReady":
        for (const name of ["onStateChange", "onError"]) this.command("addEventListener", [name]);
        this.update({ ready: true });
        break;
      case "initialDelivery":
      case "infoDelivery":
        this.deliver(info);
        break;
      case "onStateChange":
        if (typeof info === "number") this.update({ playing: info === PLAYING });
        break;
      case "onError":
        if (typeof info === "number") this.update({ error: info, playing: false });
        break;
    }
  };

  /** Takes the values the player reports. */
  private deliver(info: unknown): void {
    if (!info || typeof info !== "object") return;
    const values = info as Record<string, unknown>;
    const change: Partial<PlayerState> = {};
    if (typeof values.currentTime === "number") change.currentTime = values.currentTime;
    if (typeof values.duration === "number") change.duration = values.duration;
    if (typeof values.playerState === "number") change.playing = values.playerState === PLAYING;
    this.update(change);
  }

  private update(change: Partial<PlayerState>): void {
    const next = { ...this.state, ...change };
    if (
      Object.entries(change).every(([key, value]) => this.state[key as keyof PlayerState] === value)
    )
      return;
    this.state = next;
    this.onChange(next);
  }

  private command(func: string, args: unknown[] = []): void {
    this.post({ event: "command", func, args, id: 1, channel: "widget" });
  }

  private post(message: object): void {
    this.iframe.contentWindow?.postMessage(JSON.stringify(message), PLAYER_ORIGIN);
  }
}
