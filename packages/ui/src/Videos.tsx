import {
  type Bookmark,
  bookmarkName,
  bookmarkUrl,
  type Card,
  videoId,
  videoThumbnail,
} from "@tracecards/core";
import { type MouseEvent, useState } from "react";
import { bookmarkMenu } from "./bookmarkActions";
import { AddBookmark, scrollIntoView } from "./Bookmarks";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { ICONS } from "./icons";
import { useAddBookmark } from "./useAddBookmark";
import type { PlayerState } from "./youtubePlayer";

const NOT_A_VIDEO = "That isn't a YouTube video. Other links go in Bookmarks.";
/** How far the skip buttons go, in seconds. */
const SKIP_SECONDS = 10;

/** The card's videos, in the order of its file. */
export function cardVideos(card: Card): Bookmark[] {
  return card.bookmarks.filter((bookmark) => bookmark.videoId);
}

interface VideoListProps {
  card: Card;
  phone: boolean;
  onPlay: (bookmark: Bookmark) => void;
}

/**
 * The Videos tab when no video plays: a field to add a video, then the videos' thumbnails, the
 * primary one first. A click plays one in the card. The field takes the focus as the tab shows,
 * except with `phone`.
 */
export function VideoList({ card, phone, onPlay }: VideoListProps) {
  const host = useHost();
  const { add, added, saving } = useAddBookmark(card);

  const onAdd = (input: string): boolean => {
    const url = bookmarkUrl(input);
    if (url !== null && !videoId(url)) {
      host.notify(NOT_A_VIDEO);
      return false;
    }
    return add(input);
  };

  const videos = cardVideos(card).sort((a, b) => Number(b.primary) - Number(a.primary));
  return (
    <>
      {!host.readOnly && (
        <AddBookmark onAdd={onAdd} focus={!phone} placeholder="Add a video…" label="Add a video" />
      )}
      <ul className="tracecards-videos">
        {videos.map((bookmark, index) => (
          <VideoTile
            key={`${index}-${bookmark.url}`}
            card={card}
            bookmark={bookmark}
            state={added.includes(bookmark.url) ? "new" : undefined}
            onPlay={onPlay}
          />
        ))}
        {saving.map((url) => (
          <VideoTile
            key={`saving-${url}`}
            card={card}
            bookmark={{ url, primary: false, videoId: videoId(url) }}
            state="saving"
            onPlay={onPlay}
          />
        ))}
      </ul>
    </>
  );
}

interface VideoTileProps {
  card: Card;
  bookmark: Bookmark;
  /** "saving" for one just added that the card doesn't have yet, "new" once it has. */
  state?: "saving" | "new" | undefined;
  onPlay: (bookmark: Bookmark) => void;
}

/** A video's thumbnail and title, with the bookmark menu on right-click and on its "…" button. */
function VideoTile({ card, bookmark, state, onPlay }: VideoTileProps) {
  const host = useHost();
  const openMenu = (event: MouseEvent<HTMLElement>, anchor?: HTMLElement) => {
    event.preventDefault();
    if (state === "saving") return;
    host.showMenu(bookmarkMenu(host, card, bookmark), event.nativeEvent, anchor);
  };
  return (
    <li
      ref={state === "saving" ? scrollIntoView : undefined}
      className={state ? `tracecards-video is-${state}` : "tracecards-video"}
      aria-busy={state === "saving"}
      onContextMenu={(event) => openMenu(event)}
    >
      <button
        type="button"
        className="tracecards-video-play"
        title={bookmark.url}
        disabled={state === "saving"}
        onClick={() => onPlay(bookmark)}
      >
        <Thumbnail id={bookmark.videoId} />
        <span className="tracecards-video-title">{bookmarkName(bookmark)}</span>
      </button>
      {bookmark.primary && <span className="tracecards-video-primary">Primary source</span>}
      <button
        type="button"
        className="clickable-icon tracecards-video-more"
        aria-label="Video options"
        disabled={state === "saving"}
        onClick={(event) => openMenu(event, event.currentTarget)}
      >
        <Icon name={ICONS.more} />
      </button>
    </li>
  );
}

/** A video's 16:9 thumbnail, with a plain icon when it can't be loaded. */
function Thumbnail({ id }: { id: string | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="tracecards-video-thumb">
      {id && !failed ? (
        <img
          src={videoThumbnail(id)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon name={ICONS.video} />
      )}
    </span>
  );
}

interface UpNextProps {
  videos: readonly Bookmark[];
  /** The URL of the video playing. */
  playing: string;
  onPlay: (bookmark: Bookmark) => void;
  onStop: () => void;
}

/** "Up next": the card's videos, numbered, in the card's place while one plays in the Videos tab. */
export function UpNext({ videos, playing, onPlay, onStop }: UpNextProps) {
  return (
    <div className="tracecards-up-next">
      <div className="tracecards-up-next-header">
        <span>Up next</span>
        <button
          type="button"
          className="clickable-icon"
          aria-label="Stop video"
          title="Stop video"
          onClick={onStop}
        >
          <Icon name={ICONS.stopVideo} />
        </button>
      </div>
      <ol className="tracecards-up-next-list">
        {videos.map((bookmark, index) => (
          <li key={`${index}-${bookmark.url}`}>
            <button
              type="button"
              className={
                bookmark.url === playing
                  ? "tracecards-up-next-item is-active"
                  : "tracecards-up-next-item"
              }
              aria-current={bookmark.url === playing}
              onClick={() => onPlay(bookmark)}
            >
              <span className="tracecards-up-next-index">{index + 1}</span>
              <Thumbnail id={bookmark.videoId} />
              <span className="tracecards-up-next-title">{bookmarkName(bookmark)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface VideoControlsProps {
  state: PlayerState;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
}

/**
 * The controls under a video playing over the card's cover: a seek bar with the time and the
 * length, then back 10 seconds, play or pause, and forward 10 seconds.
 */
export function VideoControls({ state, onToggle, onSeek }: VideoControlsProps) {
  // The time the seek bar is dragged to, until it's let go.
  const [dragged, setDragged] = useState<number | null>(null);
  const time = dragged ?? state.currentTime;
  return (
    <div className="tracecards-video-controls">
      <div className="tracecards-video-seek">
        <span className="tracecards-video-time">{formatTime(time)}</span>
        <input
          type="range"
          min={0}
          max={state.duration}
          step={0.1}
          value={Math.min(time, state.duration)}
          aria-label="Seek"
          disabled={!state.ready}
          onChange={(event) => setDragged(Number(event.target.value))}
          onPointerUp={() => {
            if (dragged !== null) onSeek(dragged);
            setDragged(null);
          }}
          onKeyUp={() => {
            if (dragged !== null) onSeek(dragged);
            setDragged(null);
          }}
        />
        <span className="tracecards-video-time">{formatTime(state.duration)}</span>
      </div>
      <div className="tracecards-video-buttons">
        <button
          type="button"
          className="tracecards-video-skip"
          aria-label={`Back ${SKIP_SECONDS} seconds`}
          disabled={!state.ready}
          onClick={() => onSeek(state.currentTime - SKIP_SECONDS)}
        >
          <Icon name={ICONS.skipBack} />
        </button>
        <button
          type="button"
          className="tracecards-video-toggle"
          aria-label={state.playing ? "Pause" : "Play"}
          disabled={!state.ready}
          onClick={onToggle}
        >
          <Icon name={state.playing ? ICONS.pause : ICONS.play} />
        </button>
        <button
          type="button"
          className="tracecards-video-skip"
          aria-label={`Forward ${SKIP_SECONDS} seconds`}
          disabled={!state.ready}
          onClick={() => onSeek(state.currentTime + SKIP_SECONDS)}
        >
          <Icon name={ICONS.skipForward} />
        </button>
      </div>
    </div>
  );
}

/** Seconds as "1:05", or "1:02:05" past an hour. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const s = String(total % 60).padStart(2, "0");
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
