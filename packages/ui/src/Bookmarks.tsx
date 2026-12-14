import {
  type Bookmark,
  bookmarkHost,
  bookmarkName,
  bookmarkUrl,
  type Card,
  isWebUrl,
  videoId,
  videoThumbnail,
} from "@tracecards/core";
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { bookmarkMenu, copyLink } from "./bookmarkActions";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { ICONS } from "./icons";
import { useAddBookmark } from "./useAddBookmark";

/** How long "Added to Videos" shows after a video is added here. */
const ADDED_TO_VIDEOS_MS = 3000;

/** A site's icon, from Google. The README discloses this, with the other network use. */
function faviconUrl(host: string): string {
  return `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(host)}`;
}

/**
 * The card's bookmarks, in the card's Bookmarks tab: a field to add one, then the primary
 * bookmark and the other links in the file's order. Videos are in the Videos tab, except the
 * primary one, which shows here too. A video added here goes there, with a note saying so. The
 * field takes the focus as the tab shows, except with `phone`, where that would bring up the
 * keyboard before a link is wanted.
 */
export function Bookmarks({ card, phone = false }: { card: Card; phone?: boolean }) {
  const host = useHost();
  // Where videos don't play, they're links like any other, listed here.
  const videosApart = host.playsVideos !== false;
  const { add, added, saving } = useAddBookmark(card);
  const [toVideos, setToVideos] = useState(0);

  useEffect(() => {
    if (toVideos === 0) return;
    const timer = window.setTimeout(() => setToVideos(0), ADDED_TO_VIDEOS_MS);
    return () => window.clearTimeout(timer);
  }, [toVideos]);

  const onAdd = (input: string): boolean => {
    if (!add(input)) return false;
    const url = bookmarkUrl(input);
    // A new count each time, so the note stays its full time after another video.
    if (videosApart && url && videoId(url)) setToVideos((count) => count + 1);
    return true;
  };

  const bookmarks = linkBookmarks(card, videosApart);
  return (
    <>
      {!host.readOnly && <AddBookmark onAdd={onAdd} focus={!phone} />}
      {toVideos > 0 && (
        <p key={toVideos} className="tracecards-added-to-videos" role="status">
          <Icon name={ICONS.video} />
          Added to Videos
        </p>
      )}
      <ul className="tracecards-bookmarks">
        {bookmarks.map((bookmark, index) => (
          <BookmarkRow
            key={`${index}-${bookmark.url}`}
            card={card}
            bookmark={bookmark}
            state={added.includes(bookmark.url) ? "new" : undefined}
          />
        ))}
        {saving
          .filter((url) => !videosApart || !videoId(url))
          .map((url) => (
            <BookmarkRow
              key={`saving-${url}`}
              card={card}
              bookmark={{ url, primary: false }}
              state="saving"
            />
          ))}
      </ul>
    </>
  );
}

/**
 * What the Bookmarks tab lists: the primary bookmark first, then the links in the file's order.
 * With `videosApart`, videos other than the primary one are left to the Videos tab.
 */
export function linkBookmarks(card: Card, videosApart = true): Bookmark[] {
  return card.bookmarks
    .filter((bookmark) => !videosApart || bookmark.primary || !bookmark.videoId)
    .sort((a, b) => Number(b.primary) - Number(a.primary));
}

/**
 * The "Add a link…" bar, or another tab's like it. Enter adds what's typed, and pasting a web
 * address adds it without putting it in the field. With `focus`, it has the focus while the tab
 * is shown.
 */
export function AddBookmark({
  onAdd,
  focus,
  placeholder = "Add a link…",
  label = "Add a link",
}: {
  onAdd: (input: string) => boolean;
  focus: boolean;
  placeholder?: string;
  label?: string;
}) {
  const [value, setValue] = useState("");
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (value.trim() !== "" && onAdd(value)) setValue("");
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text/plain");
    if (bookmarkUrl(text) === null) return;
    event.preventDefault();
    onAdd(text);
  };

  return (
    <label className="tracecards-add-bookmark">
      <Icon name={ICONS.add} />
      <input
        ref={field}
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        spellCheck={false}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
    </label>
  );
}

interface BookmarkRowProps {
  card: Card;
  bookmark: Bookmark;
  /** "saving" for one just added that the card doesn't have yet, "new" once it has. */
  state?: "saving" | "new" | undefined;
}

/**
 * A bookmark that opens in the browser, with its menu on right-click and on its
 * "…" button. One being saved has no menu yet, and comes into view.
 */
function BookmarkRow({ card, bookmark, state }: BookmarkRowProps) {
  const host = useHost();
  const openMenu = (event: MouseEvent<HTMLElement>, anchor?: HTMLElement) => {
    event.preventDefault();
    if (state === "saving") return;
    host.showMenu(bookmarkMenu(host, card, bookmark), event.nativeEvent, anchor);
  };
  return (
    <li
      ref={state === "saving" ? scrollIntoView : undefined}
      className={state ? `tracecards-bookmark is-${state}` : "tracecards-bookmark"}
      aria-busy={state === "saving"}
      onContextMenu={(event) => openMenu(event)}
    >
      <a
        className="tracecards-bookmark-link"
        // Shown without a link when it isn't a web address, so a click can't start a program.
        href={isWebUrl(bookmark.url) ? bookmark.url : undefined}
        target="_blank"
        rel="noopener noreferrer"
        title={bookmark.url}
        onClick={(event) => {
          if (!host.copiesLinks || !isWebUrl(bookmark.url)) return;
          event.preventDefault();
          void copyLink(host, bookmark.url);
        }}
      >
        <BookmarkIcon bookmark={bookmark} />
        <span className="tracecards-bookmark-name">{bookmarkName(bookmark)}</span>
        {bookmark.primary && <span className="tracecards-primary-tag">Primary source</span>}
        <span className="tracecards-bookmark-host">{bookmarkHost(bookmark.url)}</span>
      </a>
      <button
        type="button"
        className="clickable-icon tracecards-bookmark-more"
        aria-label="Bookmark options"
        disabled={state === "saving"}
        onClick={(event) => openMenu(event, event.currentTarget)}
      >
        <Icon name={ICONS.more} />
      </button>
    </li>
  );
}

export function scrollIntoView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "nearest" });
}

/** A video's thumbnail, or a site's icon, with a plain icon when the image can't be loaded. */
function BookmarkIcon({ bookmark }: { bookmark: Bookmark }) {
  const [failed, setFailed] = useState(false);
  const { videoId } = bookmark;
  const src = videoId ? videoThumbnail(videoId) : faviconUrl(bookmarkHost(bookmark.url));
  return (
    <span className={videoId ? "tracecards-bookmark-icon is-video" : "tracecards-bookmark-icon"}>
      {failed ? (
        <Icon name={videoId ? ICONS.video : ICONS.link} />
      ) : (
        <img src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />
      )}
    </span>
  );
}
