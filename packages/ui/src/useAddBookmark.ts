import type { Card } from "@tracecards/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { newBookmarkUrl, saveBookmark } from "./bookmarkActions";
import { useHost } from "./host";

/** How long a new bookmark stays highlighted once it's saved. The CSS animations match it. */
const NEW_HIGHLIGHT_MS = 1200;

export interface AddBookmark {
  /**
   * Adds a bookmark from what the user typed or pasted. False, after telling the user why, when
   * it can't be added.
   */
  add: (input: string) => boolean;
  /** URLs just added that the card has, to highlight for a moment. */
  added: readonly string[];
  /** URLs just added that the card doesn't have yet, to show faded at the end of the list. */
  saving: readonly string[];
}

/**
 * Adding bookmarks to a card, for its Videos and Bookmarks tabs. Saves go one after another, so
 * each reads the file the one before it wrote, and two quick pastes of the same URL are caught.
 */
export function useAddBookmark(card: Card): AddBookmark {
  const host = useHost();
  // The ref has the URLs without waiting for a render, so two quick pastes are checked against
  // each other.
  const [added, setAddedState] = useState<string[]>([]);
  const addedNow = useRef<string[]>([]);
  const setAdded = useCallback((change: (urls: string[]) => string[]) => {
    addedNow.current = change(addedNow.current);
    setAddedState(addedNow.current);
  }, []);
  const saves = useRef(Promise.resolve());

  const add = (input: string): boolean => {
    const url = newBookmarkUrl(host, card, input, addedNow.current);
    if (url === null) return false;
    setAdded((urls) => [...urls, url]);
    const save = saves.current.then(() => saveBookmark(host, card, url));
    saves.current = save.then(() => undefined);
    void save.then((saved) => {
      if (!saved) setAdded((urls) => urls.filter((other) => other !== url));
    });
    return true;
  };

  useEffect(() => {
    const shown = added.filter((url) => card.bookmarks.some((bookmark) => bookmark.url === url));
    if (shown.length === 0) return;
    const timer = window.setTimeout(
      () => setAdded((urls) => urls.filter((url) => !shown.includes(url))),
      NEW_HIGHLIGHT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [added, card.bookmarks, setAdded]);

  const has = (url: string) => card.bookmarks.some((bookmark) => bookmark.url === url);
  return {
    add,
    added: added.filter(has),
    saving: added.filter((url) => !has(url)),
  };
}
