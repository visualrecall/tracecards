import { type Bookmark, type Card, videoStart } from "@tracecards/core";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { INITIAL_PLAYER_STATE, type PlayerState, YouTubePlayer } from "./youtubePlayer";

export interface VideoPlayer {
  /** The URL of the video playing, or null. */
  playing: string | null;
  state: PlayerState;
  /** Plays a video from the time its URL gives, or pauses or resumes it if it's the one playing. */
  play: (bookmark: Bookmark) => void;
  stop: () => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  /** For the element the player shows in, which is moved over the slot. */
  stage: RefObject<HTMLDivElement | null>;
  /** For the empty element inside it that takes the player's iframe. */
  mount: RefObject<HTMLDivElement | null>;
}

/**
 * One video player for a card's screen. Its stage is laid over the element `slot` returns, and
 * follows it as the screen is resized or scrolled. An iframe moved in the page reloads, so the
 * stage stays where it is in the page and only its position changes. With no slot, the video
 * plays on unseen.
 */
export function useVideoPlayer(
  card: Card | undefined,
  screen: RefObject<HTMLElement | null>,
  slot: () => HTMLElement | null,
): VideoPlayer {
  const [playing, setPlaying] = useState<string | null>(null);
  const [state, setState] = useState<PlayerState>(INITIAL_PLAYER_STATE);
  const player = useRef<YouTubePlayer | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const slotNow = useRef(slot);
  useLayoutEffect(() => {
    slotNow.current = slot;
  });

  // The player goes once nothing plays.
  useEffect(() => {
    if (playing !== null || !player.current) return;
    player.current.destroy();
    player.current = null;
  }, [playing]);

  const stop = () => {
    setPlaying(null);
    setState(INITIAL_PLAYER_STATE);
  };

  const toggle = () => {
    if (state.playing) player.current?.pause();
    else player.current?.play();
  };

  const play = (bookmark: Bookmark) => {
    if (bookmark.url === playing) {
      toggle();
      return;
    }
    const id = bookmark.videoId;
    if (!id || !mount.current) return;
    const start = videoStart(bookmark.url);
    setPlaying(bookmark.url);
    if (player.current) {
      player.current.load(id, start);
    } else {
      setState({ ...INITIAL_PLAYER_STATE, currentTime: start });
      player.current = new YouTubePlayer(mount.current, id, start, setState);
    }
  };

  const seek = (seconds: number) => {
    const end = state.duration > 0 ? state.duration : Infinity;
    player.current?.seekTo(Math.min(Math.max(0, seconds), end));
  };

  // A video deleted from the card, or whose link changed, stops.
  if (playing !== null && !card?.bookmarks.some((bookmark) => bookmark.url === playing)) stop();

  useEffect(
    () => () => {
      player.current?.destroy();
      player.current = null;
    },
    [],
  );

  // After every render, since the slot changes with the tab.
  useLayoutEffect(() => place(screen.current, stage.current, slot()));

  useEffect(() => {
    const element = screen.current;
    if (!element || playing === null) return;
    const update = () => place(element, stage.current, slotNow.current());
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update, true);
    };
  }, [screen, playing]);

  // Keys pressed in the player go to YouTube's page, never to the app, so Esc wouldn't close the
  // card. A click in the player still reaches it after the focus is taken back; YouTube's own
  // keyboard shortcuts are lost, and the controls stand in for them.
  useEffect(() => {
    const doc = screen.current?.ownerDocument;
    const win = doc?.defaultView;
    if (!doc || !win || playing === null) return;
    let timer: number | undefined;
    const onBlur = () => {
      win.clearTimeout(timer);
      // The focus has moved into the iframe once the window has lost it.
      timer = win.setTimeout(() => {
        const element = stage.current;
        if (
          element &&
          doc.activeElement?.tagName === "IFRAME" &&
          element.contains(doc.activeElement)
        )
          element.focus({ preventScroll: true });
      });
    };
    win.addEventListener("blur", onBlur);
    return () => {
      win.clearTimeout(timer);
      win.removeEventListener("blur", onBlur);
    };
  }, [screen, playing]);

  return { playing, state, play, stop, toggle, seek, stage, mount };
}

/** Lays the stage over the slot, at 16:9 from its top, or hides it when there's no slot to show. */
function place(
  screen: HTMLElement | null,
  stage: HTMLElement | null,
  slot: HTMLElement | null,
): void {
  if (!screen || !stage) return;
  const box = slot?.getBoundingClientRect();
  const shown = box !== undefined && box.width > 0;
  stage.classList.toggle("is-unplaced", !shown);
  if (!shown) return;
  const origin = screen.getBoundingClientRect();
  stage.style.setProperty("--tracecards-stage-left", `${box.left - origin.left}px`);
  stage.style.setProperty("--tracecards-stage-top", `${box.top - origin.top}px`);
  stage.style.setProperty("--tracecards-stage-width", `${box.width}px`);
}
